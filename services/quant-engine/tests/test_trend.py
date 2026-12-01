import numpy as np
import pytest

from engine.trend import LOOKBACKS, trend_allocation, trend_signal, trend_weights_history


def _walk(n=500, seed=3, drift=0.0):
    rng = np.random.default_rng(seed)
    return 100 * np.exp(np.cumsum(rng.normal(drift, 0.03, n)))


@pytest.mark.parametrize("cut", [220, 330, 450])
def test_no_lookahead(cut):
    b, e = _walk(seed=1), _walk(seed=2)
    w = trend_weights_history(b, e)
    b2, e2 = b.copy(), e.copy()
    b2[cut + 1 :] *= 5.0  # آینده را خراب می‌کنیم
    e2[cut + 1 :] *= 0.2
    w2 = trend_weights_history(b2, e2)
    np.testing.assert_allclose(w[: cut + 1], w2[: cut + 1])


def test_uptrend_long_downtrend_short_and_caps():
    up = np.linspace(100, 300, 400)
    down = np.linspace(300, 100, 400)
    a = trend_allocation(up, down)
    assert a["btc_signal"] == 1.0 and a["eth_signal"] == -1.0
    assert a["btc_weight"] > 0 > a["eth_weight"]
    assert a["gross_leverage"] <= 2.0 + 1e-9
    w = trend_weights_history(_walk(seed=5), _walk(seed=6))
    assert np.abs(w).sum(axis=1).max() <= 2.0 + 1e-9


def test_signal_is_average_of_lookbacks():
    c = _walk(seed=9)
    i = len(c) - 1
    manual = np.mean([1.0 if c[i] > c[i - L + 1 : i + 1].mean() else -1.0 for L in LOOKBACKS])
    assert trend_signal(c)[-1] == pytest.approx(manual)


def test_needs_history():
    with pytest.raises(ValueError):
        trend_allocation([1.0] * 50, [1.0] * 50)
