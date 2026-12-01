"""خانواده‌های استراتژی. هر تابع وزن W[d, s] را فقط از ستون‌های <= d می‌سازد.

همه سیگنال‌ها از قیمت لحظه تصمیم (close) و فاندینگ معلوم در همان لحظه ساخته می‌شوند؛
هیچ تابعی به dd.ret یا dd.exec_px روزهای آینده نگاه نمی‌کند (تست ضد نگاه به آینده).
"""
from __future__ import annotations

import numpy as np

from .daily import Daily


def _lag_ret(close: np.ndarray, L: int) -> np.ndarray:
    out = np.full_like(close, np.nan)
    out[L:] = close[L:] / close[:-L] - 1
    return out


def _vol(close: np.ndarray, L: int = 30) -> np.ndarray:
    """انحراف معیار سالانه بازده روزانه L روز گذشته (فقط گذشته)."""
    r = np.full_like(close, np.nan)
    r[1:] = np.log(close[1:] / close[:-1])
    out = np.full_like(close, np.nan)
    for i in range(L, len(close)):
        out[i] = np.nanstd(r[i - L + 1 : i + 1], axis=0) * np.sqrt(365)
    return out


_VOL_CACHE: dict[int, np.ndarray] = {}


def vol(dd: Daily, L: int = 30) -> np.ndarray:
    key = (id(dd), L)
    if key not in _VOL_CACHE:
        _VOL_CACHE[key] = _vol(dd.close, L)
    return _VOL_CACHE[key]


def tsmom(dd: Daily, L: int = 30, target_vol: float = 0.5, max_gross: float = 1.5, allow_short: bool = True, n_max: int = 40) -> np.ndarray:
    """روند سری زمانی: هر کوین جهان، اگر بازده L روزه مثبت لانگ، اگر منفی شورت (فقط فیوچرز).
    اندازه هر پوزیشن با معکوس نوسان؛ سبد به نوسان هدف و سقف اهرم کل محدود می‌شود."""
    sig = np.sign(_lag_ret(dd.close, L))
    if not allow_short:
        sig = np.clip(sig, 0, None)
    sig[:, ~dd.has_futures] = np.clip(sig[:, ~dd.has_futures], 0, None)
    v = vol(dd)
    raw = np.where(dd.in_universe & np.isfinite(v) & (v > 0), sig / v, 0.0)
    raw = np.nan_to_num(raw)
    n = np.maximum(1, (raw != 0).sum(axis=1, keepdims=True))
    W = raw / n * target_vol * np.sqrt(np.minimum(n, n_max))  # تنوع: نوسان سبد ~ هدف
    return _cap(W, max_gross)


def xsmom(dd: Daily, L: int = 30, k: int = 5, skip: int = 1, gross: float = 1.0, long_only: bool = False) -> np.ndarray:
    """مومنتوم مقطعی: لانگ k کوین قوی‌تر، شورت k کوین ضعیف‌تر (بازار-خنثی)."""
    r = _lag_ret(dd.close, L)
    if skip:
        r = np.vstack([np.full((skip, r.shape[1]), np.nan), r[:-skip]]) if skip else r
    W = np.zeros_like(dd.close)
    for i in range(len(W)):
        ok = dd.in_universe[i] & np.isfinite(r[i])
        if ok.sum() < 2 * k:
            continue
        idx = np.where(ok)[0]
        order = idx[np.argsort(r[i, idx])]
        longs = order[-k:]
        W[i, longs] = gross / (2 * k) if not long_only else gross / k
        if not long_only:
            shortable = [j for j in order if dd.has_futures[j]][:k]
            W[i, shortable] = -gross / (2 * k)
    return W


def carry(dd: Daily, k: int = 5, gross: float = 1.0) -> np.ndarray:
    """کری فاندینگ: شورت گران‌ترین فاندینگ، لانگ ارزان‌ترین (فقط فیوچرز)."""
    f = dd.funding_now
    W = np.zeros_like(dd.close)
    for i in range(len(W)):
        ok = dd.in_universe[i] & dd.has_futures & np.isfinite(f[i])
        if ok.sum() < 2 * k:
            continue
        idx = np.where(ok)[0]
        order = idx[np.argsort(f[i, idx])]
        W[i, order[:k]] = gross / (2 * k)
        W[i, order[-k:]] = -gross / (2 * k)
    return W


def btc_trend(dd: Daily, L: int = 50, lev: float = 1.0, allow_short: bool = False, sym: str = "BTC") -> np.ndarray:
    """روند ساده روی یک دارایی: بالای میانگین L روزه لانگ، پایین آن بیرون (یا شورت)."""
    j = dd.symbols.index(sym)
    c = dd.close[:, j]
    ma = np.full_like(c, np.nan)
    for i in range(L, len(c)):
        ma[i] = np.nanmean(c[i - L + 1 : i + 1])
    s = np.where(c > ma, 1.0, -1.0 if allow_short else 0.0)
    s[~np.isfinite(ma)] = 0
    W = np.zeros_like(dd.close)
    W[:, j] = s * lev
    return W


def vol_target(dd: Daily, W: np.ndarray, target: float = 0.4, lookback: int = 30, max_lev: float = 2.0) -> np.ndarray:
    """نوسان سبد را با بازده گذشته خود سبد به هدف می‌رساند (اهرم روز d فقط از بازده‌های تا d−1)."""
    R = np.nan_to_num(dd.ret)
    port = (np.nan_to_num(W) * R).sum(axis=1)
    out = W.copy()
    for i in range(len(W)):
        hist = port[max(0, i - lookback) : i - 1]  # بازده روز i−1 تا اجرای روز i کامل نشده؛ یک روز حاشیه
        if len(hist) < 10:
            continue
        sd = hist.std() * np.sqrt(365)
        scale = min(max_lev, target / sd) if sd > 0 else 1.0
        out[i] = W[i] * scale
    return out


def _cap(W: np.ndarray, max_gross: float) -> np.ndarray:
    g = np.abs(W).sum(axis=1, keepdims=True)
    f = np.where(g > max_gross, max_gross / np.maximum(g, 1e-12), 1.0)
    return W * f
