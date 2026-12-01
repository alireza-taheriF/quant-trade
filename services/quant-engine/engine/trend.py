"""ربات روند BTC/ETH: تنها استراتژی که در بک‌تست Walk-Forward روی داده واقعی هر سال
۲۰۲۱ تا ۲۰۲۶ مثبت بود (docs/backtest-report.md، دور ۳).

قاعده:
1. برای BTC و ETH، با هر بازه L ∈ {50, 100, 150, 200} روز: قیمت بالای میانگین L روزه → +1،
   پایین آن → −1. میانگین چهار عدد سیگنال هر دارایی است (بین −1 و +1).
2. وزن پایه هر دارایی = سیگنال / 2 (نیمی BTC، نیمی ETH). منفی یعنی شورت فیوچرز.
3. هدف نوسان: بازده سبد پایه در ۳۰ روز گذشته (بدون آخرین روز ناتمام) سالانه می‌شود و همه وزن‌ها در
   min(سقف اهرم، 0.40 / نوسان) ضرب می‌شوند. سقف اهرم کل ۲.

ورودی‌ها قیمت‌های بسته شدن روزانه تا لحظه تصمیم‌اند؛ خروجی وزن امروز. هیچ مقداری از آینده
خوانده نمی‌شود (تست test_trend.py).
"""
from __future__ import annotations

from typing import Dict, Sequence

import numpy as np

LOOKBACKS = (50, 100, 150, 200)
TARGET_VOL = 0.40
MAX_LEVERAGE = 2.0
VOL_LOOKBACK = 30
MIN_VOL_SAMPLES = 10


def trend_signal(closes: Sequence[float], lookbacks: Sequence[int] = LOOKBACKS) -> np.ndarray:
    """سیگنال هر روز (−1..+1). روزهایی که هنوز بلندترین میانگین ساخته نشده، آن بازه ۰ است."""
    c = np.asarray(closes, dtype=float)
    out = np.zeros(len(c))
    cs = np.concatenate([[0.0], np.cumsum(c)])
    for L in lookbacks:
        s = np.zeros(len(c))
        for i in range(L - 1, len(c)):
            ma = (cs[i + 1] - cs[i + 1 - L]) / L
            s[i] = 1.0 if c[i] > ma else -1.0
        out += s
    return out / len(lookbacks)


def trend_weights_history(
    btc: Sequence[float],
    eth: Sequence[float],
    target_vol: float = TARGET_VOL,
    max_leverage: float = MAX_LEVERAGE,
) -> np.ndarray:
    """وزن [روز، (BTC, ETH)] برای کل تاریخچه؛ وزن روز i فقط از قیمت‌های 0..i ساخته می‌شود."""
    b = np.asarray(btc, dtype=float)
    e = np.asarray(eth, dtype=float)
    if len(b) != len(e):
        raise ValueError("btc and eth closes must be aligned and of equal length")
    base = np.stack([trend_signal(b), trend_signal(e)], axis=1) / 2.0
    rets = np.zeros_like(base)
    rets[:-1, 0] = b[1:] / b[:-1] - 1
    rets[:-1, 1] = e[1:] / e[:-1] - 1
    port = (base * rets).sum(axis=1)  # port[i] = بازده i→i+1؛ در روز i هنوز معلوم نیست
    out = base.copy()
    for i in range(len(base)):
        hist = port[max(0, i - VOL_LOOKBACK) : i - 1]  # تا i−2؛ بازده i−1→i هم ممکن است ناتمام باشد
        if len(hist) < MIN_VOL_SAMPLES:
            continue
        sd = float(np.std(hist)) * np.sqrt(365)
        scale = min(max_leverage, target_vol / sd) if sd > 0 else 1.0
        out[i] = base[i] * scale
    gross = np.abs(out).sum(axis=1, keepdims=True)
    return np.where(gross > max_leverage, out * (max_leverage / np.maximum(gross, 1e-12)), out)


def trend_allocation(btc: Sequence[float], eth: Sequence[float]) -> Dict[str, float]:
    """وزن امروز (کسری از سرمایه؛ منفی = شورت) و جزئیات برای نمایش."""
    if len(btc) < max(LOOKBACKS):
        raise ValueError(f"need at least {max(LOOKBACKS)} daily closes")
    w = trend_weights_history(btc, eth)[-1]
    sig_b = float(trend_signal(btc)[-1])
    sig_e = float(trend_signal(eth)[-1])
    base_gross = (abs(sig_b) + abs(sig_e)) / 2
    return {
        "btc_weight": round(float(w[0]), 4),
        "eth_weight": round(float(w[1]), 4),
        "gross_leverage": round(float(abs(w[0]) + abs(w[1])), 4),
        "btc_signal": sig_b,
        "eth_signal": sig_e,
        "vol_scale": round(float((abs(w[0]) + abs(w[1])) / base_gross), 4) if base_gross > 0 else 0.0,
        "target_vol": TARGET_VOL,
        "max_leverage": MAX_LEVERAGE,
    }
