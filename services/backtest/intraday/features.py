"""ویژگی‌های point-in-time برای معاملات درون‌روزی (۱۵ دقیقه، ۳۰ دقیقه، ۱ ساعت).

هر ردیف = بسته شدن یک کندل. همه ستون‌ها فقط از کندل‌های ≤ همان کندل ساخته می‌شوند
(تست `test_intraday_features_point_in_time`). برچسب (بازده آینده) جداست و فقط در آموزش،
آن هم با فاصله پاکسازی (purge) از داده آزمون، استفاده می‌شود.
"""
from __future__ import annotations

import sys
from pathlib import Path

import numpy as np
import pandas as pd

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "quant-engine"))
sys.path.insert(0, str(ROOT / "data-pipeline"))

from engine import indicators as I  # noqa: E402
from engine.sessions import session_features  # noqa: E402

BAR = {"15m": "15min", "30m": "30min", "1h": "1h"}


def _htf(df: pd.DataFrame, rule: str) -> pd.DataFrame:
    """روند تایم‌فریم بالاتر، فقط از کندل‌های بالاتر بسته‌شده (shift یک کندل بالاتر)."""
    agg = df.resample(rule, label="left", closed="left").agg(
        {"open": "first", "high": "max", "low": "min", "close": "last", "volume": "sum"}).dropna()
    c = agg["close"]
    h = pd.DataFrame({
        "htf_ema_trend": np.sign(I.ema(c, 20) - I.ema(c, 50)),
        "htf_rsi": I.rsi(c, 14),
        "htf_cloud": I.ichimoku(agg)["cloud_pos"],
        "htf_st": I.supertrend(agg)["direction"],
    })
    # مقدار کندل بالاتر که در T باز شد، تا T+rule معلوم نیست → از T+rule قابل استفاده
    h.index = h.index + pd.Timedelta(rule)
    return h


def build(df: pd.DataFrame, tf: str, btc: pd.DataFrame | None = None) -> pd.DataFrame:
    bar = BAR[tf]
    c = df["close"]
    ind = I.compute_all(df)
    a = ind["atr_14"]
    f = pd.DataFrame(index=df.index)
    lr = np.log(c)
    for n in (1, 2, 4, 8, 16, 32):
        f[f"ret_{n}"] = (lr - lr.shift(n)) / (a / c)          # بازده نرمال‌شده با ATR
    f["vol_ratio"] = (a / c) / (a / c).rolling(96).mean()     # رژیم نوسان
    f["rsi"] = ind["rsi_14"] / 100
    f["stochrsi_k"] = ind["stochrsi_k"] / 100
    f["stochrsi_kd"] = (ind["stochrsi_k"] - ind["stochrsi_d"]) / 100
    f["macd_hist"] = ind["macd_hist"] / a
    f["macd_line"] = ind["macd"] / a
    f["bb_pct_b"] = ind["bb_pct_b"]
    f["bb_width"] = ind["bb_bandwidth"] / ind["bb_bandwidth"].rolling(96).mean()
    for k in ("cloud_pos", "cloud_color", "tk_cross", "chikou_signal"):
        f[f"ichi_{k}"] = ind[f"ichi_{k}"]
    f["ichi_kijun_dist"] = (c - ind["ichi_kijun"]) / a
    f["ichi_cloud_thick"] = (ind["ichi_span_a"] - ind["ichi_span_b"]) / a
    f["adx"] = ind["adx"] / 100
    f["di_diff"] = (ind["plus_di"] - ind["minus_di"]) / 100
    f["st_dir"] = ind["st_direction"]
    for n in (20, 50, 200):
        f[f"sma{n}_dist"] = (c - ind[f"sma_{n}"]) / a
    f["ema9_21"] = (ind["ema_9"] - ind["ema_21"]) / a
    f["vwap_dist"] = (c - ind["vwap"]) / a
    f["mfi"] = ind["mfi_14"] / 100
    f["cci"] = ind["cci_20"] / 200
    f["willr"] = ind["willr_14"] / 100
    qv = df["quote_volume"]
    f["vol_z"] = (np.log(qv + 1) - np.log(qv + 1).rolling(96).mean()) / np.log(qv + 1).rolling(96).std()
    f["taker_ratio"] = (df["taker_buy_quote"].rolling(4).sum() / qv.rolling(4).sum()) - 0.5
    f["range_pos"] = (c - df["low"].rolling(32).min()) / (df["high"].rolling(32).max() - df["low"].rolling(32).min())
    # آشکارساز شوک قیمتی: جایگزین قابل‌آزمون خبر شوک در بک‌تست (حرکت ≥ ۳ ATR در یک کندل یا حجم ≥ ۴ انحراف)
    f["shock"] = ((((c - c.shift(1)).abs() / a.shift(1)) >= 3) | (f["vol_z"] >= 4)).astype(float)
    f["shock_recent"] = f["shock"].rolling(4).max()
    f = f.join(session_features(df, bar))
    htf_rule = {"15m": "1h", "30m": "4h", "1h": "4h"}[tf]
    f = f.join(_htf(df, htf_rule).reindex(df.index, method="ffill"))
    if btc is not None:
        bl = np.log(btc["close"]).reindex(df.index)
        ba = I.atr(btc).reindex(df.index) / btc["close"].reindex(df.index)
        f["btc_ret_4"] = (bl - bl.shift(4)) / ba
        f["btc_ret_16"] = (bl - bl.shift(16)) / ba
        f["btc_rsi"] = I.rsi(btc["close"]).reindex(df.index) / 100
        f["rel_strength_16"] = f["ret_16"] - f["btc_ret_16"]
    f["atr_pct"] = a / c
    return f.replace([np.inf, -np.inf], np.nan)
