"""جدول معاملات ممکن: برای هر روز، هر کوین جهان (۸۰ پرحجم همان ماه)، هر جهت و هر افق.

ستون‌ها:
- ویژگی‌ها فقط از داده تا لحظه تصمیم (00:00 UTC روز d).
- ورود: قیمت بسته شدن کندل 00:00–04:00 (۴ ساعت بعد از تصمیم).
- حد سود و حد ضرر با فاصله برابر m × ATR روزانه؛ پس حدس تصادفی ≈ ۵۰٪.
- نتیجه: TP (۱)، SL (۰) یا TIMEOUT؛ ساعت تا نتیجه؛ بازده در زمان نتیجه؛ resolve_time برای
  اینکه آموزش فقط ردیف‌هایی را ببیند که نتیجه‌شان قبل از زمان آموزش معلوم بوده است.
"""
from __future__ import annotations

import sys
from pathlib import Path

import numpy as np
import pandas as pd

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from research.daily import build_daily  # noqa: E402
from wf.data import DATA_DIR, build_panel  # noqa: E402

# افق (روز) → ضریب ATR برای فاصله حد سود/ضرر
HORIZONS = {1: 0.75, 3: 1.25, 7: 2.0}
UNIVERSE = 80
FEATURES = [
    "side", "r1", "r3", "r7", "r14", "r30", "r90", "vol30", "atr_pct", "trend", "pos30", "rsi14",
    "vratio", "vrank", "fund", "fund7", "tech", "deriv", "btc_r7", "btc_r30", "btc_trend", "fg", "rel30",
]


def _lagret(c: np.ndarray, L: int) -> np.ndarray:
    out = np.full_like(c, np.nan)
    out[L:] = np.log(c[L:] / c[:-L])
    return out


def _rolling(f, a: np.ndarray, L: int) -> np.ndarray:
    out = np.full_like(a, np.nan)
    for i in range(L, len(a) + 1):
        out[i - 1] = f(a[i - L : i], axis=0)
    return out


def _rsi(c: np.ndarray, n: int = 14) -> np.ndarray:
    d = np.diff(c, axis=0, prepend=np.nan)
    up, dn = np.clip(d, 0, None), np.clip(-d, 0, None)
    out = np.full_like(c, np.nan)
    au = np.nanmean(up[1 : n + 1], axis=0)
    ad = np.nanmean(dn[1 : n + 1], axis=0)
    for i in range(n + 1, len(c)):
        au = (au * (n - 1) + np.nan_to_num(up[i])) / n
        ad = (ad * (n - 1) + np.nan_to_num(dn[i])) / n
        out[i] = 100 - 100 / (1 + au / np.where(ad == 0, np.nan, ad))
    return out


def _features(dd, p):
    """همه ویژگی‌ها برای همه [روز، نماد]؛ سطر d فقط از داده تا 00:00 همان روز."""
    S = len(dd.symbols)
    c = dd.close
    # ── ویژگی‌های روزانه (هر سطر d فقط از ستون‌های <= d)
    lr = np.vstack([np.full((1, S), np.nan), np.log(c[1:] / c[:-1])])
    feats = {
        "r1": _lagret(c, 1), "r3": _lagret(c, 3), "r7": _lagret(c, 7), "r14": _lagret(c, 14),
        "r30": _lagret(c, 30), "r90": _lagret(c, 90),
        "vol30": _rolling(np.nanstd, lr, 30) * np.sqrt(365),
    }
    tr = np.zeros_like(c)
    for L in (20, 50, 100, 200):
        ma = _rolling(np.nanmean, c, L)
        tr += np.where(np.isfinite(ma), np.sign(c - ma), 0)
    feats["trend"] = tr / 4
    hi30, lo30 = _rolling(np.nanmax, c, 30), _rolling(np.nanmin, c, 30)
    feats["pos30"] = (c - lo30) / np.where(hi30 - lo30 > 0, hi30 - lo30, np.nan)
    feats["rsi14"] = _rsi(c)
    v = dd.volume
    feats["vratio"] = _rolling(np.nanmean, v, 7) / _rolling(np.nanmean, v, 30)
    v30 = _rolling(np.nansum, np.nan_to_num(v), 30)
    feats["vrank"] = np.where(dd.in_universe, pd.DataFrame(np.where(dd.in_universe, v30, np.nan)).rank(axis=1, pct=True).to_numpy(), np.nan)
    feats["fund"] = dd.funding_now
    f_shift = np.vstack([np.full((2, S), np.nan), dd.funding[:-2]])  # فقط تسویه‌های کامل‌شده قبل از تصمیم
    feats["fund7"] = _rolling(np.nanmean, f_shift, 7)

    # امتیاز فاکتورهای موتور در کندلی که در 00:00 بسته می‌شود
    t4 = p.index
    dec_bar = {d: t4.get_loc(d - pd.Timedelta(hours=4)) for d in dd.days if (d - pd.Timedelta(hours=4)) in t4}
    tech = np.full_like(c, np.nan)
    deriv = np.full_like(c, np.nan)
    for j, s in enumerate(dd.symbols):
        fr = p.factors[s]
        tv, dv = fr["technical"].to_numpy(), fr["derivatives"].to_numpy()
        for i, d in enumerate(dd.days):
            k = dec_bar.get(d)
            if k is not None:
                tech[i, j], deriv[i, j] = tv[k], dv[k]
    feats["tech"], feats["deriv"] = tech, deriv
    jb = dd.symbols.index("BTC")
    for k in ("r7", "r30", "trend"):
        feats[f"btc_{k}"] = np.repeat(feats[k][:, jb : jb + 1], S, axis=1)
    feats["fg"] = np.repeat(dd.fear_greed[:, None], S, axis=1)
    feats["rel30"] = feats["r30"] - feats["btc_r30"]
    atr = p.atr.to_numpy()
    return feats, atr, dec_bar, t4, S


def build(start: str = "2020-01", end: str = "2025-12") -> pd.DataFrame:
    cache = DATA_DIR / "panel" / f"planner_{start}_{end}_{UNIVERSE}.pkl"
    if cache.exists():
        return pd.read_pickle(cache)
    dd = build_daily(start, end, top_n=UNIVERSE)
    p = build_panel(start, end)
    assert dd.symbols == p.symbols
    feats, atr, dec_bar, t4, S = _features(dd, p)

    c = dd.close
    # ── مسیر قیمت ۴ ساعته برای برچسب‌ها
    O4, H4, L4, C4 = (p.open.to_numpy(), p.high.to_numpy(), p.low.to_numpy(), p.close.to_numpy())
    rows = []
    for i, d in enumerate(dd.days):
        k = dec_bar.get(d)
        if k is None or k + 2 + 6 * max(HORIZONS) >= len(t4):
            continue
        cols = np.where(dd.in_universe[i])[0]
        for j in cols:
            entry = C4[k + 1, j]
            a = atr[k, j]
            if not (np.isfinite(entry) and np.isfinite(a) and a > 0):
                continue
            base = {f: feats[f][i, j] for f in FEATURES if f not in ("side", "atr_pct")}
            base["atr_pct"] = a / entry
            for side in (1, -1):
                if side == -1 and not dd.has_futures[j]:
                    continue
                for H, m in HORIZONS.items():
                    step = m * a
                    tp, sl = entry + side * step, entry - side * step
                    out, hrs, ret, rb = 2, 6 * H * 4, np.nan, k + 1 + 6 * H
                    for b in range(k + 2, k + 2 + 6 * H):
                        hh, ll = H4[b, j], L4[b, j]
                        if not np.isfinite(hh):
                            out = -1
                            break
                        hit_sl = ll <= sl if side == 1 else hh >= sl
                        hit_tp = hh >= tp if side == 1 else ll <= tp
                        if hit_sl or hit_tp:
                            out = 0 if hit_sl else 1  # هر دو در یک کندل → حد ضرر (بدبینانه)
                            hrs = (b - k - 1) * 4
                            ret = -step / entry if hit_sl else step / entry
                            rb = b
                            break
                    if out == -1:
                        continue
                    if out == 2:
                        last = C4[k + 1 + 6 * H, j]
                        ret = side * (last / entry - 1) if np.isfinite(last) else np.nan
                    rows.append({"day": d, "sym": dd.symbols[j], "side": side, "H": H, "entry": entry, "step_pct": step / entry,
                                 "outcome": out, "hours": hrs, "ret": ret, "resolve_time": t4[min(rb, len(t4) - 1)] + pd.Timedelta(hours=4),
                                 **base})
    df = pd.DataFrame(rows)
    df.to_pickle(cache)
    return df


if __name__ == "__main__":
    df = build()
    print(df.shape)
    print(df.groupby(["H", "side"]).outcome.value_counts(normalize=True).unstack().round(3))


def latest_candidates(start: str = "2020-01", end: str = "2026-10") -> pd.DataFrame:
    """کاندیداهای آخرین روز موجود (بدون برچسب): همان ویژگی‌های آموزش، برای برنامه امروز."""
    dd = build_daily(start, end, top_n=UNIVERSE)
    p = build_panel(start, end)
    feats, atr, dec_bar, t4, S = _features(dd, p)
    i = len(dd.days) - 1
    d = dd.days[i]
    k = dec_bar[d]
    rows = []
    for j in np.where(dd.in_universe[i])[0]:
        price, a = dd.close[i, j], atr[k, j]
        if not (np.isfinite(price) and np.isfinite(a) and a > 0):
            continue
        base = {f: feats[f][i, j] for f in FEATURES if f not in ("side", "atr_pct")}
        base["atr_pct"] = a / price
        for side in (1, -1):
            if side == -1 and not dd.has_futures[j]:
                continue
            for H, m in HORIZONS.items():
                rows.append({"day": d, "sym": dd.symbols[j], "side": side, "H": H, "entry": price, "step_pct": m * a / price, **base})
    return pd.DataFrame(rows)
