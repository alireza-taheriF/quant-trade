"""محاسبه امتیاز فاکتورها از داده خام، فقط با داده تا همان لحظه (point-in-time).

همین کد هم در سرویس زنده و هم در بک‌تست Walk-Forward استفاده می‌شود، پس سیگنالی که
کاربر امروز می‌بیند با همان فرمولی ساخته می‌شود که عملکرد گذشته‌اش سنجیده شده است.

ورودی: کندل‌های یک نماد با ستون‌های open, high, low, close, quote_volume, taker_buy_quote
(ایندکس = زمان باز شدن کندل، UTC) و سری فاندینگ و ترس و طمع.
خروجی: برای هر کندل، امتیاز ۰ تا ۱۰۰ هر فاکتور که فقط از کندل‌های <= همان کندل ساخته شده.
فاکتوری که داده point-in-time ندارد NaN برمی‌گرداند و در ترکیب وزن نمی‌گیرد.
"""
from __future__ import annotations

import numpy as np
import pandas as pd

FACTORS = ("fundamental", "technical", "derivatives", "news", "sentiment")


def ema(x: pd.Series, span: int) -> pd.Series:
    return x.ewm(span=span, adjust=False).mean()


def rsi(close: pd.Series, period: int = 14) -> pd.Series:
    d = close.diff()
    up = d.clip(lower=0).ewm(alpha=1 / period, adjust=False).mean()
    dn = (-d.clip(upper=0)).ewm(alpha=1 / period, adjust=False).mean()
    rs = up / dn.replace(0, np.nan)
    return (100 - 100 / (1 + rs)).fillna(50.0)


def true_range(df: pd.DataFrame) -> pd.Series:
    prev = df["close"].shift(1)
    return pd.concat([df["high"] - df["low"], (df["high"] - prev).abs(), (df["low"] - prev).abs()], axis=1).max(axis=1)


def daily_atr(df: pd.DataFrame, period: int = 14) -> pd.Series:
    """ATR روزانه که در هر کندل ۴ساعته فقط از روزهای کامل‌شده قبلی ساخته می‌شود."""
    d = df.resample("1D").agg({"open": "first", "high": "max", "low": "min", "close": "last"}).dropna()
    atr = true_range(d).ewm(alpha=1 / period, adjust=False).mean()
    # ATR روز D فقط بعد از بسته شدن D معلوم است → از شروع روز D+1 قابل استفاده
    atr.index = atr.index + pd.Timedelta(days=1)
    return atr.reindex(df.index, method="ffill")


def technical_score(df: pd.DataFrame) -> pd.Series:
    c = df["close"]
    atr = true_range(df).ewm(alpha=1 / 14, adjust=False).mean()
    vol = (atr / c).clip(lower=1e-4)
    e20, e50 = ema(c, 20), ema(c, 50)
    trend = np.tanh((e20 - e50) / (c * vol * 2))
    mom = (rsi(c) - 50) / 50
    macd = ema(c, 12) - ema(c, 26)
    hist = np.tanh((macd - ema(macd, 9)) / (c * vol * 0.5))
    s = 50 + 50 * (0.45 * trend + 0.30 * mom + 0.25 * hist)
    s[:50] = np.nan  # گرم شدن اندیکاتورها
    return s.clip(0, 100)


def derivatives_score(df: pd.DataFrame, funding: pd.Series | None) -> pd.Series:
    """جریان سفارش و ازدحام فیوچرز.

    - نسبت خرید taker (پول تهاجمی خریدار به کل حجم) در ۶ کندل اخیر: بالای ۵۰٪ صعودی.
    - فاندینگ: آخرین نرخ اعلام‌شده تا همان لحظه. فاندینگ خیلی مثبت یعنی لانگ‌ها شلوغ‌اند
      و ریسک لیکوئید زنجیره‌ای بالاست، پس امتیاز را پایین می‌آورد (و برعکس).
    """
    qv = df["quote_volume"].rolling(6).sum()
    tb = df["taker_buy_quote"].rolling(6).sum()
    tbr = (tb / qv.replace(0, np.nan)).fillna(0.5)
    flow = np.tanh((tbr - 0.5) / 0.03)
    if funding is None or funding.empty:
        crowd = pd.Series(0.0, index=df.index)
        has = pd.Series(False, index=df.index)
    else:
        # فاندینگ اعلام‌شده در calc_time؛ در بسته شدن کندل t فقط نرخ‌های <= close_time معلوم‌اند.
        close_time = df.index + pd.Timedelta(hours=4)
        f = funding.reindex(funding.index.union(close_time)).ffill().reindex(close_time)
        f.index = df.index
        has = f.notna()
        crowd = np.tanh((f.fillna(0.0001) - 0.0001) / 0.0003)
    s = 50 + 30 * flow - 22 * crowd
    return s.clip(0, 100).where(has | (df["quote_volume"] > 0))


def sentiment_score(index: pd.DatetimeIndex, fear_greed: pd.Series) -> pd.Series:
    """ترس و طمع معکوس. مقدار روز D حوالی 00:00 UTC همان روز منتشر می‌شود؛ برای
    اطمینان فقط مقداری استفاده می‌شود که دست‌کم یک ساعت قبل از بسته شدن کندل منتشر شده."""
    close_time = index + pd.Timedelta(hours=4) - pd.Timedelta(hours=1)
    fg = fear_greed.reindex(fear_greed.index.union(close_time)).ffill().reindex(close_time)
    fg.index = index
    return (100 - fg).clip(0, 100)


def factor_frame(
    df: pd.DataFrame,
    funding: pd.Series | None,
    fear_greed: pd.Series,
    fundamental: float | None = None,
    news: pd.Series | None = None,
) -> pd.DataFrame:
    out = pd.DataFrame(index=df.index)
    out["fundamental"] = np.nan if fundamental is None else float(fundamental)
    out["technical"] = technical_score(df)
    out["derivatives"] = derivatives_score(df, funding)
    out["news"] = np.nan if news is None else news.reindex(df.index).astype(float)
    out["sentiment"] = sentiment_score(df.index, fear_greed)
    return out


def composite(frame: pd.DataFrame, weights: dict[str, float]) -> pd.Series:
    """میانگین وزنی فقط روی فاکتورهای موجود؛ فاکتور NaN وزنش را به بقیه می‌دهد."""
    w = pd.Series({k: max(0.0, weights.get(k, 0.0)) for k in FACTORS})
    vals = frame[list(FACTORS)]
    mask = vals.notna()
    wsum = mask.mul(w, axis=1).sum(axis=1)
    total = vals.fillna(0).mul(w, axis=1).sum(axis=1) / wsum.replace(0, np.nan)
    return total.round(2)


def alignment(frame: pd.DataFrame) -> pd.Series:
    """همگرایی فاکتورهای موجود: 100 × (1 − std/50)."""
    std = frame[list(FACTORS)].std(axis=1, ddof=0)
    return (100 * (1 - std / 50)).clip(0, 100)
