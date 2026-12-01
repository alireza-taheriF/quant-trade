"""آزمون رو به جلو با مدل یخ‌زده: هر روز برنامه ساخته و اجرا می‌شود، بدون آموزش دوباره.

نتیجه هر پوزیشن از برچسب واقعی همان ردیف (مسیر واقعی کندل‌های ۴ ساعته) می‌آید و فقط وقتی به
سرمایه اضافه می‌شود که زمان نتیجه‌اش رسیده باشد. فاندینگ واقعی روی شورت‌ها لحاظ می‌شود.
"""
from __future__ import annotations

import numpy as np
import pandas as pd

from .model import HorizonModel
from .plan import ROUND_TRIP_COST, PlanConfig, build_plan, simulate_outcomes, summarize


def run(df: pd.DataFrame, m: HorizonModel, start: str, end: str, funding: pd.DataFrame, cfg: PlanConfig = PlanConfig(),
        initial: float = 10_000.0) -> dict:
    d = df[(df.H == m.H)]
    days = sorted(d.day[(d.day >= pd.Timestamp(start, tz="UTC")) & (d.day < pd.Timestamp(end, tz="UTC"))].unique())
    by_day = {k: g for k, g in d[d.day.isin(days)].groupby("day")}
    equity = initial
    open_pos: list[dict] = []
    curve, taken, batches = [], [], []
    fcum = funding.cumsum()

    def fund_between(sym: str, a: pd.Timestamp, b: pd.Timestamp) -> float:
        if sym not in fcum.columns:
            return 0.0
        s = fcum[sym]
        va = s.asof(a) if a >= s.index[0] else 0.0
        vb = s.asof(b) if b >= s.index[0] else 0.0
        return float(np.nan_to_num(vb) - np.nan_to_num(va))

    for day in days:
        still = []
        for p in open_pos:
            if p["resolve_time"] <= day:
                pnl = p["notional"] * (p["ret"] - ROUND_TRIP_COST)
                if p["side"] == -1:
                    pnl += p["notional"] * fund_between(p["sym"], p["day"], p["resolve_time"])
                equity += pnl
                p["pnl"] = pnl
                taken.append(p)
            else:
                still.append(p)
        open_pos = still
        curve.append((day, equity))
        slots = cfg.max_positions - len(open_pos)
        if slots <= 0 or day not in by_day or equity <= 0:
            continue
        held = {p["sym"] for p in open_pos}
        free_equity = equity - sum(p["notional"] for p in open_pos)
        plan = build_plan(by_day[day], m, equity, PlanConfig(**{**cfg.__dict__, "max_positions": slots}), exclude=held)
        if plan.empty:
            continue
        # سقف کل: مجموع ارزش پوزیشن‌های باز و تازه از max_gross × سرمایه بیشتر نشود
        room = max(0.0, cfg.max_gross * equity - (equity - free_equity))
        if plan.notional.sum() > room:
            plan["notional"] *= room / plan.notional.sum() if plan.notional.sum() > 0 else 0
        sims = simulate_outcomes(plan, m, equity, n=4000, seed=len(batches))
        q10, q50, q90 = np.quantile(sims, [0.1, 0.5, 0.9])
        batches.append({"day": day, "n": len(plan), "pred_p10": q10, "pred_p50": q50, "pred_p90": q90,
                        "pred_p_loss": float((sims < 0).mean()), "realized": float((plan.notional * (plan.ret - ROUND_TRIP_COST)).sum())})
        for _, r in plan.iterrows():
            open_pos.append({k: r[k] for k in ("day", "sym", "side", "notional", "ret", "outcome", "hours", "resolve_time", "p_tp", "p_sl", "q", "ev", "step_pct")})
    for p in open_pos:  # پایان دوره: پوزیشن‌های باز با نتیجه واقعی‌شان بسته حساب می‌شوند
        equity += p["notional"] * (p["ret"] - ROUND_TRIP_COST)
        p["pnl"] = p["notional"] * (p["ret"] - ROUND_TRIP_COST)
        taken.append(p)
    eq = pd.Series(dict(curve)).sort_index()
    if len(eq):
        eq.iloc[-1] = equity
    return {"final": equity, "equity": eq, "trades": pd.DataFrame(taken), "batches": pd.DataFrame(batches)}


def report(res: dict, m: HorizonModel) -> dict:
    t, b, eq = res["trades"], res["batches"], res["equity"]
    out = {"final": round(res["final"], 2), "trades": int(len(t))}
    if len(eq):
        out["max_dd_pct"] = round(float((eq / eq.cummax() - 1).min() * 100), 1)
    if len(t):
        out["realized_tp_rate"] = round(float((t.outcome == 1).mean()), 4)
        out["predicted_tp_rate"] = round(float(t.p_tp.mean()), 4)
        res_ = t[t.outcome != 2]
        out["realized_win_given_resolved"] = round(float((res_.outcome == 1).mean()), 4) if len(res_) else None
        out["predicted_q"] = round(float(t.q.mean()), 4)
        tp = t[t.outcome == 1]
        out["hours_to_tp_predicted_median"] = m.hours_tp[0.5]
        out["hours_to_tp_realized_median"] = float(tp.hours.median()) if len(tp) else None
        t = t.assign(bucket=pd.cut(t.p_tp, [0, 0.3, 0.4, 0.5, 0.6, 1.0]))
        out["calibration"] = t.groupby("bucket", observed=True).agg(n=("outcome", "size"), predicted=("p_tp", "mean"),
                                                                     realized=("outcome", lambda s: float((s == 1).mean()))).round(3).reset_index().astype(str).to_dict("records")
    if len(b):
        inside = ((b.realized >= b.pred_p10) & (b.realized <= b.pred_p90)).mean()
        out["band_10_90_coverage"] = round(float(inside), 3)
        out["pred_p_loss_mean"] = round(float(b.pred_p_loss.mean()), 3)
        out["realized_loss_share"] = round(float((b.realized < 0).mean()), 3)
    return out
