"""ضد نگاه به آینده برای ویژگی‌ها، برچسب و شبیه‌ساز درون‌روزی."""
import sys
from pathlib import Path

import numpy as np
import pandas as pd

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from intraday.features import build  # noqa: E402
from intraday.sim import SimConfig, simulate  # noqa: E402


def _px(n=1500, seed=3):
    rng = np.random.default_rng(seed)
    c = 100 * np.exp(np.cumsum(rng.normal(0, 0.004, n)))
    o = np.r_[c[0], c[:-1]]
    idx = pd.date_range("2026-02-02", periods=n, freq="15min", tz="UTC")
    qv = rng.uniform(1e5, 1e6, n)
    return pd.DataFrame({"open": o, "high": np.maximum(o, c) * 1.002, "low": np.minimum(o, c) * 0.998, "close": c,
                         "volume": qv / c, "quote_volume": qv, "taker_buy_quote": qv * rng.uniform(0.4, 0.6, n)}, index=idx)


def test_intraday_features_point_in_time():
    px, btc = _px(), _px(seed=9)
    t = 1200
    a = build(px, "15m", btc).iloc[: t + 1]
    bad, bad_btc = px.copy(), btc.copy()
    bad.iloc[t + 1:] *= 5
    bad_btc.iloc[t + 1:] *= 5
    b = build(bad, "15m", bad_btc).iloc[: t + 1]
    pd.testing.assert_frame_equal(a, b)


def test_sim_enters_next_open_and_charges_costs():
    px = _px(200)
    px["atr_pct"] = 0.01
    sig = pd.Series(0, index=px.index)
    sig.iloc[100] = 1
    cfg = SimConfig(hold_bars=2, stop_atr=50, alloc=1.0, fee=0.001, slippage=0.0)
    curve, trades = simulate({"X": px}, {"X": sig}, cfg)
    tr = trades.iloc[0]
    assert tr.t_in == px.index[101] and tr.entry == px["open"].iloc[101]
    assert tr.t_out == px.index[102] and tr.exit == px["close"].iloc[102]
    assert np.isclose(tr.ret, px["close"].iloc[102] / px["open"].iloc[101] - 1 - 0.002)


def test_sim_stop_first_and_gap():
    idx = pd.date_range("2026-01-01", periods=6, freq="1h", tz="UTC")
    px = pd.DataFrame({"open": [100, 100, 100, 90, 90, 90], "high": [101, 101, 130, 91, 91, 91],
                       "low": [99, 99, 70, 89, 89, 89], "close": [100, 100, 100, 90, 90, 90], "atr_pct": 0.05}, index=idx)
    sig = pd.Series([1, 0, 0, 0, 0, 0], index=idx)
    _, t = simulate({"X": px}, {"X": sig}, SimConfig(hold_bars=3, stop_atr=1.0, alloc=1, fee=0, slippage=0))
    assert t.iloc[0].reason == "stop" and t.iloc[0].exit == 95.0   # هم سقف هم کف لمس شد → اول حد ضرر
