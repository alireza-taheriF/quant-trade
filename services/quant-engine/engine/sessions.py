"""ساعت بازارهای جهانی و ویژگی‌های جلسه‌ای برای معاملات درون‌روزی.

همه ساعت‌ها به UTC. توکیو، سنگاپور/هنگ‌کنگ، لندن و نیویورک هرکدام با منطقه زمانی خودشان
حساب می‌شوند تا ساعت تابستانی (لندن و نیویورک) خودکار درست باشد؛ ژاپن ساعت تابستانی ندارد.

ویژگی‌ها (همه در لحظه بسته شدن کندل معلوم‌اند):
- asia / london / newyork: کندل داخل ساعت کاری آن بازار است
- overlap_ln_ny: هم‌پوشانی لندن و نیویورک (پرنوسان‌ترین ساعت‌ها)
- asia_range_pos: جای قیمت نسبت به سقف/کف جلسه آسیای همان روز، فقط بعد از بسته شدن آسیا
  (> 1 شکست سقف، < 0 شکست کف)
- tokyo_fix: پنجره ۰:۴۵ تا ۱:۱۵ UTC (فیکس ساعت ۹:۵۵ توکیو)؛ نوسان ارزی ین
- weekend: شنبه/یکشنبه UTC — نقدشوندگی کمتر
- hour_sin / hour_cos: ساعت روز به‌صورت پیوسته
"""
from __future__ import annotations

import numpy as np
import pandas as pd

MARKETS = {
    # نام: (منطقه زمانی، شروع، پایان) به وقت محلی
    "tokyo": ("Asia/Tokyo", 9, 15),
    "hongkong": ("Asia/Hong_Kong", 9, 16),
    "london": ("Europe/London", 8, 17),
    "newyork": ("America/New_York", 9, 17),
}


def market_open(index: pd.DatetimeIndex, market: str) -> np.ndarray:
    tz, start, end = MARKETS[market]
    local = index.tz_convert(tz)
    return ((local.hour >= start) & (local.hour < end) & (local.dayofweek < 5)).astype(bool)


def session_features(df: pd.DataFrame, bar: str = "15min") -> pd.DataFrame:
    idx = df.index
    close_t = idx + pd.Timedelta(bar)  # ویژگی در لحظه بسته شدن کندل
    out = pd.DataFrame(index=idx)
    asia = market_open(idx, "tokyo") | market_open(idx, "hongkong")
    out["asia"] = asia.astype(float)
    out["london"] = market_open(idx, "london").astype(float)
    out["newyork"] = market_open(idx, "newyork").astype(float)
    out["overlap_ln_ny"] = (out["london"] * out["newyork"])
    out["weekend"] = (idx.dayofweek >= 5).astype(float)
    mins = idx.hour * 60 + idx.minute
    out["tokyo_fix"] = ((mins >= 45) & (mins < 75)).astype(float)
    h = (idx.hour + idx.minute / 60) / 24
    out["hour_sin"], out["hour_cos"] = np.sin(2 * np.pi * h), np.cos(2 * np.pi * h)

    # محدوده جلسه آسیا (۰۰:۰۰ تا ۰۸:۰۰ UTC هر روز)؛ تنها بعد از ۰۸:۰۰ قابل استفاده
    day = idx.floor("1D")
    in_asia_win = np.asarray(idx.hour < 8)
    hi = df["high"].where(in_asia_win).groupby(day).transform("max")
    lo = df["low"].where(in_asia_win).groupby(day).transform("min")
    ready = close_t >= (day + pd.Timedelta(hours=8))
    pos = (df["close"] - lo) / (hi - lo).replace(0, np.nan)
    out["asia_range_pos"] = pos.where(ready)
    out["asia_range_width"] = ((hi - lo) / df["close"]).where(ready)
    return out
