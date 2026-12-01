"""چارچوب پژوهش روزانه (برداری و سریع) برای استراتژی‌های سبدی.

زمان‌بندی ضد نگاه به آینده:
- تصمیم روز d در 00:00 UTC با داده‌ای گرفته می‌شود که تا همان لحظه بسته شده است.
- اجرا با قیمت بسته شدن کندل 00:00–04:00 (یعنی ۴ ساعت بعد) انجام می‌شود.
- بازده روز d از 04:00 روز d تا 04:00 روز d+1 است.
- کارمزد taker + لغزش روی گردش سبد، و فاندینگ واقعی روی پوزیشن‌های فیوچرز کم می‌شود.
- جهان هر ماه: ۴۰ نماد پرحجم ۳۰ روز قبل از شروع ماه (monthly_universe).
"""
from __future__ import annotations

import sys
from dataclasses import dataclass
from pathlib import Path

import numpy as np
import pandas as pd

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from wf.data import DATA_DIR, Panel, build_panel, monthly_universe  # noqa: E402

COST = 0.0005 + 0.0005  # کارمزد taker + لغزش، هر طرف


@dataclass
class Daily:
    days: pd.DatetimeIndex
    symbols: list[str]
    close: np.ndarray  # قیمت بسته شدن در لحظه تصمیم (00:00)، [D, S]
    exec_px: np.ndarray  # قیمت اجرا (04:00)
    ret: np.ndarray  # بازده روز d از اجرای d تا اجرای d+1
    funding: np.ndarray  # جمع نرخ فاندینگ پرداختی لانگ در همان بازه (شورت دریافت می‌کند)
    in_universe: np.ndarray  # bool [D, S]
    has_futures: np.ndarray  # bool [S]
    volume: np.ndarray  # حجم دلاری روز قبل از تصمیم
    fear_greed: np.ndarray  # [D] مقدار منتشرشده تا لحظه تصمیم
    funding_now: np.ndarray  # آخرین نرخ فاندینگ معلوم در لحظه تصمیم [D, S]


def build_daily(start: str = "2020-01", end: str = "2026-10", top_n: int = 40) -> Daily:
    cache = DATA_DIR / "panel" / f"daily_{start}_{end}_{top_n}.pkl"
    if cache.exists():
        return pd.read_pickle(cache)
    p: Panel = build_panel(start, end)
    c4 = p.close
    # کندل شروع‌شده 20:00 روز قبل، در 00:00 بسته می‌شود → قیمت لحظه تصمیم
    dec = c4[c4.index.hour == 20].copy()
    dec.index = dec.index.normalize() + pd.Timedelta(days=1)
    # کندل شروع‌شده 00:00 در 04:00 بسته می‌شود → قیمت اجرا
    ex = c4[c4.index.hour == 0].copy()
    ex.index = ex.index.normalize()
    days = dec.index.intersection(ex.index)
    dec, ex = dec.reindex(days), ex.reindex(days)
    ret = ex.shift(-1) / ex - 1

    qv = p.quote_volume.resample("1D").sum(min_count=1).reindex(days).shift(1)

    fund = np.zeros((len(days), len(p.symbols)))
    fnow = np.full((len(days), len(p.symbols)), np.nan)
    for j, s in enumerate(p.symbols):
        f = p.funding[s]
        if not len(f):
            continue
        # فاندینگ‌هایی که بین اجرای d (04:00) و اجرای d+1 تسویه می‌شوند
        starts = days + pd.Timedelta(hours=4)
        cs = f.cumsum()
        a = cs.reindex(cs.index.union(starts)).ffill().reindex(starts).fillna(0).to_numpy()
        fund[:-1, j] = a[1:] - a[:-1]
        fnow[:, j] = f.reindex(f.index.union(days)).ffill().reindex(days).to_numpy()

    uni = np.zeros((len(days), len(p.symbols)), dtype=bool)
    col = {s: j for j, s in enumerate(p.symbols)}
    month = None
    members: list[int] = []
    for i, d in enumerate(days):
        ms = pd.Timestamp(year=d.year, month=d.month, day=1, tz="UTC")
        if ms != month:
            month = ms
            members = [col[s] for s in monthly_universe(p, ms, top_n)]
        uni[i, members] = True

    fg = p.fear_greed
    fg_at = fg.reindex(fg.index.union(days - pd.Timedelta(hours=1))).ffill().reindex(days - pd.Timedelta(hours=1)).to_numpy()

    out = Daily(
        days=days,
        symbols=list(p.symbols),
        close=dec.to_numpy(),
        exec_px=ex.to_numpy(),
        ret=ret.to_numpy(),
        funding=fund,
        in_universe=uni & np.isfinite(ex.to_numpy()) & np.isfinite(dec.to_numpy()),
        has_futures=np.array([p.has_futures[s] for s in p.symbols]),
        volume=qv.to_numpy(),
        fear_greed=fg_at,
        funding_now=fnow,
    )
    cache.parent.mkdir(parents=True, exist_ok=True)
    pd.to_pickle(out, cache)
    return out


def backtest(dd: Daily, W: np.ndarray, start: str, end: str, initial: float = 10_000.0) -> dict:
    """بازده سبد با وزن‌های W[d, s] (کسری از سرمایه؛ منفی = شورت). وزن روز d فقط از داده تا d ساخته شده."""
    m = (dd.days >= pd.Timestamp(start, tz="UTC")) & (dd.days < pd.Timestamp(end, tz="UTC"))
    idx = np.where(m)[0]
    W = np.nan_to_num(W)
    R = np.nan_to_num(dd.ret)
    eq = initial
    curve = []
    prev = np.zeros(W.shape[1])
    for i in idx:
        w = W[i]
        turnover = np.abs(w - prev).sum()
        # لانگ تا ۱ برابر سرمایه روی اسپات (بدون فاندینگ)؛ مازاد لانگ و همه شورت‌ها روی فیوچرز
        longs = np.clip(w, 0, None)
        lsum = longs.sum()
        perp_long = longs * (max(0.0, lsum - 1.0) / lsum) if lsum > 0 else longs
        perp = perp_long + np.clip(w, None, 0)
        pnl = (w * R[i]).sum() - (perp * dd.funding[i]).sum() - turnover * COST
        eq *= 1 + max(pnl, -0.99)
        curve.append(eq)
        # وزن‌ها با حرکت قیمت جابه‌جا می‌شوند؛ گردش روز بعد نسبت به وزن جابه‌جاشده حساب می‌شود
        grown = w * (1 + R[i])
        tot = 1 + (w * R[i]).sum()
        prev = grown / tot if tot > 0 else np.zeros_like(w)
        if eq <= initial * 0.01:
            break
    s = pd.Series(curve, index=dd.days[idx[: len(curve)]])
    r = s.pct_change().dropna()
    peak = s.cummax()
    return {
        "final": float(s.iloc[-1]) if len(s) else initial,
        "ret_pct": (float(s.iloc[-1]) / initial - 1) * 100 if len(s) else 0.0,
        "mdd_pct": float((s / peak - 1).min() * 100) if len(s) else 0.0,
        "sharpe": float(r.mean() / r.std() * np.sqrt(365)) if len(r) > 2 and r.std() > 0 else 0.0,
        "curve": s,
    }


def years(dd: Daily) -> list[tuple[str, str]]:
    out = []
    for y in range(2021, 2027):
        out.append((f"{y}-01-01", f"{y + 1}-01-01" if y < 2026 else "2026-11-01"))
    return out
