"""فیلتر رژیم سه‌شرطی (تأییدشده فاز ۳). روزانه، فقط لانگ.

رژیم «روشن» در روز D اگر هر سه برقرار باشد (همه با بسته شدن روز D−1، پس point-in-time):
  ۱. بسته شدن BTC بالای SMA ۲۰۰ روزه
  ۲. شیب SMA ۵۰ روزه BTC مثبت: SMA50 امروز > SMA50 ده روز قبل
  ۳. پهنا: بیش از ۵۰٪ نمادهای یونیورس همان روز بالای SMA ۵۰ روزه خودشان
رژیم خاموش = ورود جدید ممنوع (پوزیشن‌های باز با سدهای خودشان بسته می‌شوند).
"""
from __future__ import annotations

import pandas as pd


def regime_daily(d1: dict[str, pd.DataFrame], universe: pd.DataFrame, btc: str = "BTC",
                 slope_lag: int = 10, breadth_min: float = 0.5) -> pd.DataFrame:
    idx = universe.index
    bc = d1[btc]["close"].reindex(idx)
    sma200 = bc.rolling(200, min_periods=200).mean()
    sma50 = bc.rolling(50, min_periods=50).mean()
    above = pd.DataFrame({s: (d["close"].reindex(idx) > d["close"].reindex(idx).rolling(50, min_periods=50).mean())
                          for s, d in d1.items()})
    members = universe.reindex(columns=above.columns).fillna(False).astype(bool)
    # پهنا در روز D: سهم اعضای یونیورس روز D (که خودش فقط از داده تا D−1 ساخته شده) که بسته شدن D
    # بالای SMA50 است. کل ستون‌ها پایین‌تر shift(1) می‌شوند، پس برای معامله روز D+1 استفاده می‌شود.
    breadth = (above & members).sum(axis=1) / members.sum(axis=1).replace(0, float("nan"))
    raw = pd.DataFrame({
        "btc_above_200": bc > sma200,
        "btc_sma50_up": sma50 > sma50.shift(slope_lag),
        "breadth": breadth,
    })
    raw["breadth_ok"] = raw["breadth"] > breadth_min
    raw["on"] = raw["btc_above_200"] & raw["btc_sma50_up"] & raw["breadth_ok"]
    # ستون‌ها در روز D از داده بسته شدن D ساخته شده‌اند → برای معامله در روز D+1
    out = raw.shift(1)
    out["on"] = out["on"].fillna(False).astype(bool)
    return out


def regime_on_bars(regime: pd.DataFrame, bar_index: pd.DatetimeIndex) -> pd.Series:
    """رژیم روزانه روی کندل‌های ۴ ساعته: کندلی که در روز D بسته می‌شود از رژیم روز D استفاده می‌کند."""
    day = bar_index.floor("1D")
    return pd.Series(regime["on"].reindex(day).fillna(False).to_numpy(), index=bar_index)
