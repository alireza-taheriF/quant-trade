"""معیارهای عملکرد و دقت پیش‌بینی."""
from __future__ import annotations

import numpy as np
import pandas as pd

BARS_PER_YEAR = 6 * 365


def perf(eq: pd.Series, initial: float) -> dict:
    r = eq.pct_change().dropna()
    peak = eq.cummax()
    dd = (eq / peak - 1).min()
    years = (eq.index[-1] - eq.index[0]).days / 365.25
    final = float(eq.iloc[-1])
    return {
        "final": final,
        "return_pct": (final / initial - 1) * 100,
        "cagr_pct": ((final / initial) ** (1 / max(years, 1e-9)) - 1) * 100,
        "max_dd_pct": float(dd * 100),
        "sharpe": float(r.mean() / r.std() * np.sqrt(BARS_PER_YEAR)) if r.std() > 0 else 0.0,
    }


def trade_stats(tr: pd.DataFrame) -> dict:
    if tr.empty:
        return {"trades": 0}
    wins = tr[tr.pnl > 0]
    losses = tr[tr.pnl <= 0]
    return {
        "trades": int(len(tr)),
        "win_rate_pct": len(wins) / len(tr) * 100,
        "profit_factor": float(wins.pnl.sum() / -losses.pnl.sum()) if len(losses) and losses.pnl.sum() < 0 else float("inf"),
        "avg_win": float(wins.pnl.mean()) if len(wins) else 0.0,
        "avg_loss": float(losses.pnl.mean()) if len(losses) else 0.0,
        "long_share_pct": float((tr.side == "LONG").mean() * 100),
        "exchange_fees": float(tr.fees.sum()),
        "funding": float(tr.funding.sum()),
        "tp1_reached_pct": float((tr.tp_hit >= 1).mean() * 100),
        "avg_bars": float(tr.bars.mean()),
    }


def signal_accuracy(sig: pd.DataFrame, start: pd.Timestamp, end: pd.Timestamp) -> dict:
    s = sig[(sig.time >= start) & (sig.time < end)]
    res = s[s.outcome.notna()]
    out = {
        "signals": int(len(s)),
        "resolved": int(len(res)),
        "hit_rate_pct": float(res.outcome.mean() * 100) if len(res) else float("nan"),
    }
    for side, name in [(1, "long"), (-1, "short")]:
        r = res[res.side == side]
        out[f"{name}_n"] = int(len(r))
        out[f"{name}_hit_pct"] = float(r.outcome.mean() * 100) if len(r) else float("nan")
    return out


def calibration(pred_pct: pd.Series, outcome: pd.Series, bins=(0, 50, 55, 60, 65, 70, 75, 100)) -> pd.DataFrame:
    df = pd.DataFrame({"pred": pred_pct, "y": outcome}).dropna()
    df["bucket"] = pd.cut(df.pred, bins=list(bins), right=False)
    g = df.groupby("bucket", observed=True).agg(n=("y", "size"), predicted=("pred", "mean"), realized=("y", lambda v: v.mean() * 100))
    return g.reset_index()


def benchmark(panel, symbols: list[str], start: pd.Timestamp, end: pd.Timestamp, initial: float) -> pd.Series:
    """خرید و نگهداری وزن برابر از ابتدای دوره (بدون کارمزد)."""
    c = panel.close.loc[(panel.close.index >= start) & (panel.close.index < end), symbols].ffill()
    base = c.iloc[0]
    return (c / base).mean(axis=1) * initial
