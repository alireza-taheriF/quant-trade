"""فاکتورها نباید به آینده نگاه کنند: تغییر کندل‌های بعد از t نباید امتیاز t را عوض کند."""
import numpy as np
import pandas as pd
import pytest

from engine.factors import composite, daily_atr, factor_frame


def _frame(n=400, seed=1):
    rng = np.random.default_rng(seed)
    idx = pd.date_range("2023-01-01", periods=n, freq="4h", tz="UTC")
    c = 100 * np.exp(np.cumsum(rng.normal(0, 0.01, n)))
    o = np.r_[c[0], c[:-1]]
    df = pd.DataFrame({"open": o, "close": c, "high": np.maximum(o, c) * 1.004, "low": np.minimum(o, c) * 0.996}, index=idx)
    df["quote_volume"] = rng.uniform(1e6, 2e6, n)
    df["taker_buy_quote"] = df["quote_volume"] * rng.uniform(0.45, 0.55, n)
    fund = pd.Series(rng.normal(1e-4, 2e-4, n // 2), index=pd.date_range("2023-01-01", periods=n // 2, freq="8h", tz="UTC"))
    fg = pd.Series(rng.uniform(10, 90, 80), index=pd.date_range("2023-01-01", periods=80, freq="1D", tz="UTC"))
    return df, fund, fg


@pytest.mark.parametrize("cut", [120, 250, 330])
def test_no_lookahead(cut):
    df, fund, fg = _frame()
    full = factor_frame(df, fund, fg)
    # آینده را کاملاً خراب می‌کنیم: قیمت، حجم، فاندینگ و ترس و طمع بعد از کندل cut
    df2, fund2, fg2 = df.copy(), fund.copy(), fg.copy()
    t = df.index[cut]
    after = df2.index > t
    df2.loc[after, ["open", "high", "low", "close"]] *= 3.0
    df2.loc[after, "taker_buy_quote"] = df2.loc[after, "quote_volume"]
    fund2[fund2.index > t + pd.Timedelta(hours=4)] = 0.01
    fg2[fg2.index > t + pd.Timedelta(hours=3)] = 99
    cut_frame = factor_frame(df2, fund2, fg2)
    pd.testing.assert_frame_equal(full.loc[:t], cut_frame.loc[:t])
    a1, a2 = daily_atr(df), daily_atr(df2)
    pd.testing.assert_series_equal(a1.loc[:t], a2.loc[:t])


def test_composite_skips_missing_factors():
    df, fund, fg = _frame()
    f = factor_frame(df, fund, fg).iloc[100:101]
    w = {"fundamental": 10, "technical": 35, "derivatives": 30, "news": 15, "sentiment": 10}
    expected = (35 * f.technical + 30 * f.derivatives + 10 * f.sentiment) / 75
    assert composite(f, w).iloc[0] == pytest.approx(round(float(expected.iloc[0]), 2))
