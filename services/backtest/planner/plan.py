"""برنامه سرمایه‌گذاری: با سرمایه X و افق H، کدام کوین‌ها، چقدر، با چه احتمالی، در چند ساعت.

۱) برای هر کاندیدا (کوین × جهت) احتمال سه نتیجه از مدل کالیبره: حد سود، حد ضرر، هیچ‌کدام تا پایان افق.
۲) ارزش انتظاری بعد از هزینه: EV = p_tp·s − p_sl·s + p_to·E[بازده|پایان افق] − هزینه رفت‌وبرگشت.
۳) انتخاب: فقط EV مثبت، یک جهت برای هر کوین، حداکثر N پوزیشن به ترتیب EV به ازای ریسک.
۴) اندازه: کسری از کِلی برای شرط دوطرفه با احتمال برد شرطی q = p_tp / (p_tp + p_sl):
   ریسک هر پوزیشن (زیان در حد ضرر) = kelly_frac × (2q − 1) × سرمایه؛ سقف هر کوین و سقف کل.
۵) توزیع سرمایه پایان افق با مونت‌کارلو و عامل مشترک بازار (همبستگی rho که از داده آموزش تخمین زده شده).
"""
from __future__ import annotations

from dataclasses import dataclass

import numpy as np
import pandas as pd
from scipy.stats import norm

from .model import HorizonModel

ROUND_TRIP_COST = 0.002  # کارمزد taker + لغزش، دو طرف


@dataclass
class PlanConfig:
    max_positions: int = 8
    kelly_frac: float = 0.25
    max_weight: float = 0.20  # سقف ارزش هر پوزیشن نسبت به سرمایه
    max_gross: float = 1.0
    min_ev: float = 0.0005  # حداقل ارزش انتظاری خالص (کسری از قیمت)


def score(cands: pd.DataFrame, m: HorizonModel) -> pd.DataFrame:
    P = m.proba(cands)
    c = cands.copy()
    c["p_sl"], c["p_tp"], c["p_to"] = P[:, 0], P[:, 1], P[:, 2]
    eto = c.side.map(m.timeout_ret).fillna(0.0)
    c["ev"] = c.p_tp * c.step_pct - c.p_sl * c.step_pct + c.p_to * eto - ROUND_TRIP_COST
    c["q"] = c.p_tp / (c.p_tp + c.p_sl)
    return c


def build_plan(cands: pd.DataFrame, m: HorizonModel, equity: float, cfg: PlanConfig = PlanConfig(), exclude: set[str] | None = None) -> pd.DataFrame:
    c = score(cands, m)
    c = c[(c.ev > cfg.min_ev) & (c.q > 0.5)]
    if exclude:
        c = c[~c.sym.isin(exclude)]
    c = c.assign(edge=c.ev / c.step_pct).sort_values("edge", ascending=False).drop_duplicates("sym")
    c = c.head(cfg.max_positions).copy()
    if c.empty:
        return c
    risk = cfg.kelly_frac * (2 * c.q - 1) * equity  # زیان در صورت خوردن حد ضرر
    notional = (risk / c.step_pct).clip(upper=cfg.max_weight * equity)
    gross = notional.sum()
    if gross > cfg.max_gross * equity:
        notional *= cfg.max_gross * equity / gross
    c["notional"] = notional
    c["risk_usd"] = notional * c.step_pct
    c["tp_usd"] = notional * c.step_pct
    return c


def simulate_outcomes(plan: pd.DataFrame, m: HorizonModel, equity: float, n: int = 20000, seed: int = 0) -> np.ndarray:
    """سود/زیان دلاری کل برنامه در پایان افق، n سناریو. عامل بازار برای لانگ مثبت و برای شورت منفی اثر دارد."""
    if plan.empty:
        return np.zeros(n)
    rng = np.random.default_rng(seed)
    k = len(plan)
    M = rng.standard_normal((n, 1))
    E = rng.standard_normal((n, k))
    side = plan.side.to_numpy()[None, :]
    z = side * np.sqrt(m.rho) * M + np.sqrt(1 - m.rho) * E  # z بزرگ = خوب برای همان پوزیشن
    u = norm.cdf(z)
    p_tp, p_sl = plan.p_tp.to_numpy()[None, :], plan.p_sl.to_numpy()[None, :]
    s = plan.step_pct.to_numpy()[None, :]
    eto = np.array([m.timeout_ret[x] for x in plan.side])[None, :]
    r = np.where(u > 1 - p_tp, s, np.where(u < p_sl, -s, eto)) - ROUND_TRIP_COST
    return (r * plan.notional.to_numpy()[None, :]).sum(axis=1)


def summarize(pnl: np.ndarray, equity: float) -> dict:
    final = equity + pnl
    q = {f"p{int(x * 100)}": float(np.quantile(final, x)) for x in (0.05, 0.1, 0.25, 0.5, 0.75, 0.9, 0.95)}
    return {**q, "p_loss": float((final < equity).mean()), "p_gain_1pct": float((final >= equity * 1.01).mean()), "mean": float(final.mean())}
