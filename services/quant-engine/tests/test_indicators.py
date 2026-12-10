import numpy as np
import pandas as pd
import pytest

from engine import indicators as I


def _frame(n=600, seed=0):
    rng = np.random.default_rng(seed)
    c = 100 * np.exp(np.cumsum(rng.normal(0, 0.01, n)))
    o = np.r_[c[0], c[:-1]]
    h = np.maximum(o, c) * (1 + rng.uniform(0, 0.005, n))
    lo = np.minimum(o, c) * (1 - rng.uniform(0, 0.005, n))
    idx = pd.date_range("2026-01-01", periods=n, freq="15min", tz="UTC")
    return pd.DataFrame({"open": o, "high": h, "low": lo, "close": c, "volume": rng.uniform(1, 10, n)}, index=idx)


def test_no_lookahead():
    """خراب کردن همه داده بعد از t نباید هیچ اندیکاتوری را در t تغییر دهد."""
    df = _frame()
    t = 450
    base = I.compute_all(df).iloc[: t + 1]
    bad = df.copy()
    bad.iloc[t + 1 :, :] *= 3.0
    after = I.compute_all(bad).iloc[: t + 1]
    pd.testing.assert_frame_equal(base, after)


def test_rsi_bounds_and_flat():
    df = _frame()
    r = I.rsi(df["close"]).dropna()
    assert ((r >= 0) & (r <= 100)).all()
    flat = pd.Series(np.full(50, 10.0))
    assert I.rsi(flat).iloc[-1] == 50.0
    up = pd.Series(np.arange(1, 51, dtype=float))
    assert I.rsi(up).iloc[-1] == 100.0


def test_bollinger_uses_population_std():
    x = pd.Series([1.0, 2.0, 3.0, 4.0])
    bb = I.bollinger(x, n=4, mult=1.0).iloc[-1]
    assert bb.basis == pytest.approx(2.5)
    assert bb.upper - bb.basis == pytest.approx(np.std([1, 2, 3, 4]))


def test_ichimoku_cloud_is_shifted_lead():
    df = _frame()
    ic = I.ichimoku(df)
    assert ic["span_a"].iloc[300] == pytest.approx(ic["span_a_lead"].iloc[300 - 25])
    assert set(ic["cloud_pos"].dropna().unique()) <= {-1.0, 0.0, 1.0}


def test_macd_hist_identity():
    m = I.macd(_frame()["close"]).dropna()
    assert np.allclose(m["hist"], m["macd"] - m["signal"])


def test_supertrend_direction():
    df = _frame()
    st = I.supertrend(df).dropna()
    assert set(st["direction"].unique()) <= {-1.0, 1.0}


def test_snapshot_shape():
    snap = I.snapshot(_frame())
    assert set(snap["states"]) >= {"rsi", "macd", "bollinger", "ichimoku", "sma_trend"}
    assert snap["price"] > 0


def test_sessions_point_in_time_and_dst():
    from engine.sessions import session_features, market_open

    df = _frame(n=400)
    t = 300
    a = session_features(df).iloc[: t + 1]
    bad = df.copy()
    bad.iloc[t + 1 :, :] *= 3.0
    pd.testing.assert_frame_equal(a, session_features(bad).iloc[: t + 1])
    # لندن ساعت ۸ محلی: زمستان ۰۸:۰۰ UTC، تابستان ۰۷:۰۰ UTC
    win = pd.DatetimeIndex(["2026-01-14 08:00", "2026-07-14 07:00", "2026-07-14 06:00"], tz="UTC")
    assert market_open(win, "london").tolist() == [True, True, False]
    # توکیو ۹ تا ۱۵ محلی = ۰۰:۰۰ تا ۰۶:۰۰ UTC، بدون ساعت تابستانی
    tk = pd.DatetimeIndex(["2026-07-14 00:00", "2026-07-14 06:00"], tz="UTC")
    assert market_open(tk, "tokyo").tolist() == [True, False]
