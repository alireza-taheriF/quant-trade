import pandas as pd
import numpy as np
from engine.probability import features
from engine.watch_worker import alert_state
from research.run import split, T, H


def test_future_perturbation_preserves_all_past_inputs():
    idx = pd.date_range(T, periods=510, freq="h")
    c = np.exp(np.random.default_rng(42).normal(0, 0.01, len(idx)).cumsum())
    bars = pd.DataFrame(
        dict(open=c, high=c * 1.01, low=c * 0.99, close=c, volume=c * 2), index=idx
    )
    old = features(bars, bars.close * 0.98)
    bars.iloc[350:] *= 30
    pd.testing.assert_frame_equal(
        old.iloc[:350], features(bars, bars.close * 0.98).iloc[:350]
    )
    assert np.isfinite(old.iloc[-1]).all()


def test_label_purging():
    i = pd.date_range(T - 200 * 24 * H, T + 180 * 24 * H, freq="h")
    for h in (1, 4, 24):
        x = pd.DataFrame({"y" + str(h): 1.0}, index=i)
        train, cal, test = split(x, T, h)
        assert i[train].max() + h * H < i[cal].min()
        assert i[cal].max() + h * H < i[test].min()


def test_missing_model_and_signal_states():
    s = {"values": {}, "states": {}, "price": 1}
    assert alert_state("SIGNAL", {}, s, None, None) == "warming_up"
    s["forecast"] = {"4": {"up": 0.53}, "above200": True}
    assert alert_state("SIGNAL", {}, s, None, None) == "watch"
    s["forecast"]["above200"] = False
    assert alert_state("SIGNAL", {}, s, None, None) == "off"
