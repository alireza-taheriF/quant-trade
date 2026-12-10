"""مدل یادگیرنده درون‌روزی و تولید سیگنال Walk-Forward.

هدف (برچسب): بازده آینده H کندل، از باز شدن کندل بعد تا بسته شدن کندل t+H، تقسیم بر ATR٪
(تا کوین‌ها و رژیم‌های نوسانی مختلف قابل مقایسه باشند). مدل: HistGradientBoostingRegressor
مشترک برای همه کوین‌ها.

Walk-forward: برای هر ماه M، مدل فقط روی کندل‌هایی آموزش می‌بیند که برچسبشان قبل از
شروع M کامل شده (فاصله پاکسازی = H کندل)، و بعد روی کل ماه M پیش‌بینی می‌کند. آستانه
ورود = چندک |پیش‌بینی| روی داده آموزش همان دور، پس آن هم از آینده خبر ندارد.
"""
from __future__ import annotations

from dataclasses import dataclass, field

import numpy as np
import pandas as pd
from sklearn.ensemble import HistGradientBoostingRegressor


@dataclass
class ModelConfig:
    hold_bars: int = 4
    train_months: int = 9          # پنجره آموزش (ماه) — 0 یعنی همه گذشته
    min_train_months: int = 4
    entry_quantile: float = 0.9    # فقط ۱۰٪ قوی‌ترین پیش‌بینی‌ها معامله می‌شوند
    max_iter: int = 200
    learning_rate: float = 0.05
    max_leaf_nodes: int = 15
    min_samples_leaf: int = 400
    l2: float = 1.0
    long_only: bool = False
    shock_filter: bool = True      # در ۴ کندل بعد از شوک، فقط هم‌جهت با حرکت شوک
    exclude: tuple[str, ...] = field(default_factory=lambda: ("atr_pct",))
    seed: int = 7


def label(df: pd.DataFrame, atr_pct: pd.Series, h: int) -> pd.Series:
    entry = df["open"].shift(-1)
    exit_ = df["close"].shift(-h)
    return np.log(exit_ / entry) / atr_pct


def stack(features: dict[str, pd.DataFrame], prices: dict[str, pd.DataFrame], h: int) -> pd.DataFrame:
    parts = []
    for s, f in features.items():
        x = f.copy()
        x["y"] = label(prices[s], f["atr_pct"], h)
        x["sym"] = s
        parts.append(x)
    return pd.concat(parts).sort_index()


def walk_forward(data: pd.DataFrame, start: str, end: str, cfg: ModelConfig, bar: str,
                 quantiles: tuple[float, ...] = ()) -> pd.DataFrame:
    """پیش‌بینی ماه‌به‌ماه در بازه [start, end). خروجی: ستون‌های sym, pred, th (و th_q برای هر چندک اضافه)."""
    cols = [c for c in data.columns if c not in ("y", "sym", *cfg.exclude)]
    ts = lambda x: pd.Timestamp(x).tz_localize("UTC") if pd.Timestamp(x).tzinfo is None else pd.Timestamp(x)
    start, end = ts(start), ts(end)
    months = pd.date_range(start.normalize(), end, freq="MS")
    bounds = [start] + [m for m in months if m > start] + [end]
    out = []
    purge = pd.Timedelta(bar) * (cfg.hold_bars + 1)
    for a, b in zip(bounds[:-1], bounds[1:]):
        if a >= b:
            continue
        tr_end = a - purge
        tr_start = data.index[0] if cfg.train_months == 0 else a - pd.DateOffset(months=cfg.train_months)
        tr = data[(data.index >= tr_start) & (data.index < tr_end)].dropna(subset=["y"])
        if tr.index.min() > a - pd.DateOffset(months=cfg.min_train_months):
            continue
        tr = tr.dropna(subset=cols, thresh=int(len(cols) * 0.8))
        m = HistGradientBoostingRegressor(max_iter=cfg.max_iter, learning_rate=cfg.learning_rate,
                                          max_leaf_nodes=cfg.max_leaf_nodes, min_samples_leaf=cfg.min_samples_leaf,
                                          l2_regularization=cfg.l2, random_state=cfg.seed)
        y = tr["y"].clip(-5, 5)
        m.fit(tr[cols], y)
        fit_abs = np.abs(m.predict(tr[cols]))
        te = data[(data.index >= a) & (data.index < b)]
        pr = pd.DataFrame({"sym": te["sym"], "pred": m.predict(te[cols]),
                           "th": float(np.quantile(fit_abs, cfg.entry_quantile))}, index=te.index)
        for q in quantiles:
            pr[f"th_{q}"] = float(np.quantile(fit_abs, q))
        pr["shock_recent"] = te["shock_recent"]
        pr["ret_1"] = te["ret_1"]
        out.append(pr)
    return pd.concat(out) if out else pd.DataFrame(columns=["sym", "pred", "th"])


def to_signals(pred: pd.DataFrame, cfg: ModelConfig, syms) -> tuple[dict, dict]:
    sig, strength = {}, {}
    for s in syms:
        p = pred[pred["sym"] == s]
        x = np.where(p["pred"] > p["th"], 1, np.where(p["pred"] < -p["th"], -1, 0))
        if cfg.long_only:
            x = np.where(x > 0, 1, 0)
        if cfg.shock_filter:
            # بعد از شوک (خبر یا حرکت ناگهانی)، فقط هم‌جهت با حرکت شوک — نه گرفتن چاقوی در حال سقوط
            against = (p["shock_recent"].fillna(0) > 0) & (np.sign(p["ret_1"].fillna(0)) != np.sign(x))
            x = np.where(against, 0, x)
        sig[s] = pd.Series(x, index=p.index)
        strength[s] = (p["pred"].abs() / p["th"]).where(x != 0, 0)
    return sig, strength
