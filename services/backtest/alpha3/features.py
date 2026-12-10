"""قاعده اولیه (کاندیدای ورود) و ویژگی‌های مدل ثانویه — فقط از OHLCV (بدون حجم taker که CCXT نمی‌دهد).

همه مقادیر در بسته شدن کندل t معلوم‌اند (تست point-in-time در tests/test_alpha3.py).
"""
from __future__ import annotations

import numpy as np
import pandas as pd

from engine import indicators as I

PRIMARY_RULES = ("breakout20", "breakout55", "pullback")


def primary_signal(df: pd.DataFrame, rule: str, ind: pd.DataFrame) -> pd.Series:
    c = df["close"]
    if rule.startswith("breakout"):
        n = int(rule.removeprefix("breakout"))
        prior_high = df["high"].rolling(n, min_periods=n).max().shift(1)
        return (c > prior_high) & (c > ind["ema_50"])
    if rule == "pullback":
        # روند صعودی (EMA50 > EMA200 و قیمت بالای EMA200) با اصلاح کوتاه (RSI ≤ 40)
        return (c > ind["ema_200"]) & (ind["ema_50"] > ind["ema_200"]) & (ind["rsi_14"] <= 40)
    raise ValueError(rule)


def bar_features(df: pd.DataFrame, d1: pd.DataFrame, ind: pd.DataFrame) -> pd.DataFrame:
    c = df["close"]
    a = ind["atr_14"]
    f = pd.DataFrame(index=df.index)
    lr = np.log(c)
    for n in (1, 6, 18, 42):
        f[f"ret_{n}"] = (lr - lr.shift(n)) / (a / c)
    f["atr_pct"] = a / c
    f["vol_regime"] = f["atr_pct"] / f["atr_pct"].rolling(180, min_periods=60).mean()
    f["rsi"] = ind["rsi_14"] / 100
    f["macd_hist"] = ind["macd_hist"] / a
    f["bb_pct_b"] = ind["bb_pct_b"]
    f["bb_width"] = ind["bb_bandwidth"]
    f["adx"] = ind["adx"] / 100
    f["di_diff"] = (ind["plus_di"] - ind["minus_di"]) / 100
    f["ichi_cloud"] = ind["ichi_cloud_pos"]
    f["ema50_dist"] = (c - ind["ema_50"]) / a
    f["ema200_dist"] = (c - ind["ema_200"]) / a
    qv = np.log(df["quote_volume"] + 1)
    f["vol_z"] = (qv - qv.rolling(90, min_periods=30).mean()) / qv.rolling(90, min_periods=30).std()
    # روزانه: فقط روزهای کامل قبلی (روز D از ابتدای D+1 معلوم است)
    dc = d1["close"]
    daily = pd.DataFrame({
        "d_sma50_dist": dc / dc.rolling(50, min_periods=50).mean() - 1,
        "d_sma200_dist": dc / dc.rolling(200, min_periods=200).mean() - 1,
        "d_ret_7": dc / dc.shift(7) - 1,
        "d_ret_30": dc / dc.shift(30) - 1,
    })
    daily.index = daily.index + pd.Timedelta(days=1)
    f = f.join(daily.reindex(df.index, method="ffill"))
    return f.replace([np.inf, -np.inf], np.nan)


def add_btc_context(f: pd.DataFrame, btc_feats: pd.DataFrame) -> pd.DataFrame:
    b = btc_feats[["ret_6", "ret_42", "rsi", "d_sma200_dist", "d_ret_30"]].add_prefix("btc_").reindex(f.index)
    out = f.join(b)
    out["rel_ret_42"] = out["ret_42"] - out["btc_ret_42"]
    return out
