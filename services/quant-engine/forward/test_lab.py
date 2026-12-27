import pandas as pd
import numpy as np
from .lab import factors, ts, H, deals
from .evaluate import ledger


def test_prefix_invariance():
    idx = pd.date_range(ts(2021), periods=800, freq="h")
    a = np.exp(np.random.default_rng(42).normal(0, 0.01, 800).cumsum())
    b = pd.DataFrame(
        dict(open=a, close=a, high=a * 1.01, low=a * 0.99, volume=a * 2), index=idx
    )
    old = factors(b)
    b.iloc[600:] *= 30
    pd.testing.assert_frame_equal(old.iloc[:600], factors(b).iloc[:600])
    assert old.iloc[599].notna().all()


def test_execution():
    t = ts(2025)
    idx = pd.date_range(t, periods=25, freq="h")
    pred = pd.DataFrame(
        dict(symbol="BTC", prob=0.60, entry=10.0, exit=10.0, trend=0.1, y=0, base=0.5),
        index=idx,
    )
    tr = deals(pred, 6, 0.5, 0, t + 24 * H)
    assert list(tr.buy) == [t + H, t + 8 * H, t + 15 * H]
    assert list(tr.sell) == [t + 7 * H, t + 14 * H, t + 21 * H]
    prices = {
        s: pd.DataFrame(dict(open=10.0), index=idx) for s in ["BTC", "ETH", "SOL"]
    }
    eq, detail = ledger(prices, tr, t, t + 24 * H, 0.0015)
    assert np.isclose(eq.total.iloc[-1], 1000 / 3 * (2 + (0.9985 / 1.0015) ** 3))
    assert np.isclose(detail.fees.sum(), -detail.pnl.sum())


def test_rejection():
    t = ts(2025)
    x = pd.DataFrame(dict(symbol="BTC", prob=0.49, trend=0.1), index=[t])
    assert deals(x, 6, 0.5, 0, t + 24 * H).empty
