"""کتابخانه اندیکاتورها با همان تعریف TradingView (Pine v5).

همه توابع فقط از داده تا همان کندل استفاده می‌کنند (point-in-time). تنها استثنای
ذاتی، چیکو اسپن ایچیموکو است که در نمودار ۲۶ کندل به عقب رسم می‌شود؛ اینجا به‌جای آن
`chikou_signal` داده می‌شود: مقایسه close[t] با close[t-26]، که در لحظه t معلوم است.
ابر ایچیموکو (Senkou A/B) هم در لحظه t همان مقداری است که ۲۶ کندل قبل ساخته شده.

ورودی DataFrame با ستون‌های open, high, low, close, volume (ایندکس زمانی UTC).
"""
from __future__ import annotations

import numpy as np
import pandas as pd


# ---------- پایه ----------

def sma(x: pd.Series, n: int) -> pd.Series:
    """ta.sma"""
    return x.rolling(n, min_periods=n).mean()


def ema(x: pd.Series, n: int) -> pd.Series:
    """ta.ema — alpha = 2/(n+1)"""
    return x.ewm(span=n, adjust=False, min_periods=n).mean()


def rma(x: pd.Series, n: int) -> pd.Series:
    """ta.rma (Wilder) — alpha = 1/n"""
    return x.ewm(alpha=1 / n, adjust=False, min_periods=n).mean()


def wma(x: pd.Series, n: int) -> pd.Series:
    w = np.arange(1, n + 1, dtype=float)
    return x.rolling(n, min_periods=n).apply(lambda v: np.dot(v, w) / w.sum(), raw=True)


def stdev(x: pd.Series, n: int) -> pd.Series:
    """ta.stdev در TradingView انحراف معیار جامعه است (ddof=0)."""
    return x.rolling(n, min_periods=n).std(ddof=0)


def true_range(df: pd.DataFrame) -> pd.Series:
    prev = df["close"].shift(1)
    tr = pd.concat([df["high"] - df["low"], (df["high"] - prev).abs(), (df["low"] - prev).abs()], axis=1).max(axis=1)
    tr.iloc[0] = df["high"].iloc[0] - df["low"].iloc[0]
    return tr


# ---------- مومنتوم ----------

def rsi(close: pd.Series, n: int = 14) -> pd.Series:
    """ta.rsi"""
    d = close.diff()
    up = rma(d.clip(lower=0), n)
    dn = rma((-d).clip(lower=0), n)
    out = 100 - 100 / (1 + up / dn.replace(0, np.nan))
    out = out.mask((dn == 0) & (up > 0), 100.0)
    return out.mask((dn == 0) & (up == 0), 50.0)


def macd(close: pd.Series, fast: int = 12, slow: int = 26, signal: int = 9) -> pd.DataFrame:
    """ta.macd → macd, signal, hist"""
    line = ema(close, fast) - ema(close, slow)
    sig = ema(line, signal)
    return pd.DataFrame({"macd": line, "signal": sig, "hist": line - sig})


def stoch_rsi(close: pd.Series, n_rsi: int = 14, n_stoch: int = 14, k: int = 3, d: int = 3) -> pd.DataFrame:
    """Stoch RSI پیش‌فرض TradingView"""
    r = rsi(close, n_rsi)
    lo, hi = r.rolling(n_stoch).min(), r.rolling(n_stoch).max()
    raw = 100 * (r - lo) / (hi - lo).replace(0, np.nan)
    kk = sma(raw, k)
    return pd.DataFrame({"k": kk, "d": sma(kk, d)})


def cci(df: pd.DataFrame, n: int = 20) -> pd.Series:
    tp = (df["high"] + df["low"] + df["close"]) / 3
    m = sma(tp, n)
    md = tp.rolling(n).apply(lambda v: np.mean(np.abs(v - v.mean())), raw=True)
    return (tp - m) / (0.015 * md)


def williams_r(df: pd.DataFrame, n: int = 14) -> pd.Series:
    hh, ll = df["high"].rolling(n).max(), df["low"].rolling(n).min()
    return -100 * (hh - df["close"]) / (hh - ll).replace(0, np.nan)


def mfi(df: pd.DataFrame, n: int = 14) -> pd.Series:
    tp = (df["high"] + df["low"] + df["close"]) / 3
    flow = tp * df["volume"]
    pos = flow.where(tp.diff() > 0, 0.0).rolling(n).sum()
    neg = flow.where(tp.diff() < 0, 0.0).rolling(n).sum()
    return 100 - 100 / (1 + pos / neg.replace(0, np.nan))


# ---------- روند ----------

def bollinger(close: pd.Series, n: int = 20, mult: float = 2.0) -> pd.DataFrame:
    """ta.bb → basis, upper, lower, %b, bandwidth"""
    basis = sma(close, n)
    dev = mult * stdev(close, n)
    upper, lower = basis + dev, basis - dev
    return pd.DataFrame({
        "basis": basis, "upper": upper, "lower": lower,
        "pct_b": (close - lower) / (upper - lower).replace(0, np.nan),
        "bandwidth": (upper - lower) / basis,
    })


def _mid(df: pd.DataFrame, n: int) -> pd.Series:
    return (df["high"].rolling(n).max() + df["low"].rolling(n).min()) / 2


def ichimoku(df: pd.DataFrame, conv: int = 9, base: int = 26, span_b: int = 52, disp: int = 26) -> pd.DataFrame:
    """ایچیموکو (۹، ۲۶، ۵۲، ۲۶).

    span_a / span_b: مقدار ابر در زیر کندل t (یعنی ساخته‌شده در t-disp)، همان چیزی که
    کاربر در نمودار زیر کندل فعلی می‌بیند. span_a_lead / span_b_lead: ابری که در t ساخته شد
    و disp کندل جلوتر رسم می‌شود (ابر آینده، بدون نگاه به آینده).
    """
    tenkan, kijun = _mid(df, conv), _mid(df, base)
    lead_a = (tenkan + kijun) / 2
    lead_b = _mid(df, span_b)
    span_a, span_b_now = lead_a.shift(disp - 1), lead_b.shift(disp - 1)
    c = df["close"]
    top, bot = np.maximum(span_a, span_b_now), np.minimum(span_a, span_b_now)
    pos = np.where(c > top, 1, np.where(c < bot, -1, 0)).astype(float)
    pos[np.isnan(top.to_numpy())] = np.nan
    return pd.DataFrame({
        "tenkan": tenkan, "kijun": kijun,
        "span_a": span_a, "span_b": span_b_now,
        "span_a_lead": lead_a, "span_b_lead": lead_b,
        "cloud_pos": pos,                                    # +1 بالای ابر، −1 زیر ابر، 0 داخل
        "cloud_color": np.sign(lead_a - lead_b),             # ابر آینده سبز(+1)/قرمز(−1)
        "tk_cross": np.sign(tenkan - kijun),
        "chikou_signal": np.sign(c - c.shift(disp - 1)),
    }, index=df.index)


def atr(df: pd.DataFrame, n: int = 14) -> pd.Series:
    """ta.atr"""
    return rma(true_range(df), n)


def adx(df: pd.DataFrame, n: int = 14) -> pd.DataFrame:
    """ta.dmi → +DI, −DI, ADX"""
    up = df["high"].diff()
    dn = -df["low"].diff()
    plus = np.where((up > dn) & (up > 0), up, 0.0)
    minus = np.where((dn > up) & (dn > 0), dn, 0.0)
    tr = rma(true_range(df), n)
    pdi = 100 * rma(pd.Series(plus, index=df.index), n) / tr
    mdi = 100 * rma(pd.Series(minus, index=df.index), n) / tr
    dx = 100 * (pdi - mdi).abs() / (pdi + mdi).replace(0, np.nan)
    return pd.DataFrame({"plus_di": pdi, "minus_di": mdi, "adx": rma(dx, n)})


def supertrend(df: pd.DataFrame, n: int = 10, mult: float = 3.0) -> pd.DataFrame:
    """ta.supertrend → line, direction (+1 صعودی، −1 نزولی)"""
    a = atr(df, n).to_numpy()
    hl2 = ((df["high"] + df["low"]) / 2).to_numpy()
    c = df["close"].to_numpy()
    up, dn = hl2 - mult * a, hl2 + mult * a
    fu, fd = up.copy(), dn.copy()
    dirn = np.full(len(c), np.nan)
    line = np.full(len(c), np.nan)
    for i in range(1, len(c)):
        if np.isnan(a[i]):
            continue
        if not np.isnan(fu[i - 1]):
            fu[i] = max(up[i], fu[i - 1]) if c[i - 1] > fu[i - 1] else up[i]
            fd[i] = min(dn[i], fd[i - 1]) if c[i - 1] < fd[i - 1] else dn[i]
        prev = dirn[i - 1] if not np.isnan(dirn[i - 1]) else 1.0
        if prev == -1 and c[i] > fd[i]:
            dirn[i] = 1
        elif prev == 1 and c[i] < fu[i]:
            dirn[i] = -1
        else:
            dirn[i] = prev
        line[i] = fu[i] if dirn[i] == 1 else fd[i]
    return pd.DataFrame({"line": line, "direction": dirn}, index=df.index)


# ---------- حجم ----------

def obv(df: pd.DataFrame) -> pd.Series:
    return (np.sign(df["close"].diff()).fillna(0) * df["volume"]).cumsum()


def vwap(df: pd.DataFrame, anchor: str = "1D") -> pd.Series:
    """VWAP جلسه‌ای (پیش‌فرض TradingView: ریست روزانه UTC)."""
    tp = (df["high"] + df["low"] + df["close"]) / 3
    key = df.index.floor(anchor)
    pv = (tp * df["volume"]).groupby(key).cumsum()
    v = df["volume"].groupby(key).cumsum()
    return pv / v.replace(0, np.nan)


# ---------- همه با هم ----------

def compute_all(df: pd.DataFrame) -> pd.DataFrame:
    """جدول کامل اندیکاتورها با نام ستون‌های پایدار، برای چارت، واچ‌لیست و مدل."""
    c = df["close"]
    out = pd.DataFrame(index=df.index)
    for n in (20, 50, 200):
        out[f"sma_{n}"] = sma(c, n)
    for n in (9, 21, 50, 200):
        out[f"ema_{n}"] = ema(c, n)
    out["rsi_14"] = rsi(c, 14)
    out = out.join(macd(c).add_prefix("macd_").rename(columns={"macd_macd": "macd"}))
    out = out.join(bollinger(c).add_prefix("bb_"))
    out = out.join(ichimoku(df).add_prefix("ichi_"))
    out = out.join(stoch_rsi(c).add_prefix("stochrsi_"))
    out = out.join(adx(df))
    out["atr_14"] = atr(df, 14)
    out = out.join(supertrend(df).add_prefix("st_"))
    out["vwap"] = vwap(df)
    out["obv"] = obv(df)
    out["cci_20"] = cci(df)
    out["willr_14"] = williams_r(df)
    out["mfi_14"] = mfi(df)
    return out


def snapshot(df: pd.DataFrame) -> dict:
    """وضعیت لحظه‌ای اندیکاتورها برای واچ‌لیست و هشدارها (فقط کندل بسته‌شده آخر)."""
    ind = compute_all(df).iloc[-1]
    c = float(df["close"].iloc[-1])
    states = {
        "rsi": "overbought" if ind.rsi_14 >= 70 else "oversold" if ind.rsi_14 <= 30 else "neutral",
        "macd": "bullish" if ind.macd_hist > 0 else "bearish",
        "bollinger": "above_upper" if c > ind.bb_upper else "below_lower" if c < ind.bb_lower else "inside",
        "ichimoku": {1.0: "above_cloud", -1.0: "below_cloud", 0.0: "in_cloud"}.get(ind.ichi_cloud_pos, "warming_up"),
        "sma_trend": "up" if c > ind.sma_50 > ind.sma_200 else "down" if c < ind.sma_50 < ind.sma_200 else "mixed",
        "supertrend": "up" if ind.st_direction == 1 else "down",
        "adx_trending": bool(ind.adx >= 25),
    }
    values = {k: (None if pd.isna(v) else round(float(v), 8)) for k, v in ind.items()}
    return {"price": c, "time": df.index[-1].isoformat(), "states": states, "values": values}
