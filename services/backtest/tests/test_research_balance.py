
import numpy as np
import pandas as pd
import pytest

from alpha4.research_balance import strategy
from alpha4.research_replay import path_for_day
from alpha4.rotation import Panel, RotConfig


def test_research_presets_do_not_modify_base():
    regime = pd.Series([False, True, True, False])
    panel = Panel(None, None, None, None, None, regime)
    cfg = RotConfig(top_k=10, target_vol=.2)
    args = panel, cfg, pd.Series([.8, .65, .9, .8]), pd.Series([0.] * 4)
    filtered, alt, target, fraction = strategy(*args, "five")
    assert not filtered.regime.any()
    assert (alt.top_k, alt.rebalance, alt.target_vol, alt.cap_mult) == (5, 6, .30, 1.25)
    assert (target, fraction) == (.04, .90)
    _, conservative, tp, part = strategy(*args, "five28")
    assert (conservative.target_vol, tp, part) == (.28, .05, .85)
    assert strategy(*args, "vt20") == (panel, cfg, None, 1.)
    assert cfg.top_k == 10 and panel.regime.sum() == 2


def test_limit_requires_crossing_after_entry():
    bars = np.full((96, 4), 100.)
    bars[0, 1] = 110
    bars[2, 1] = 104
    bars[3, 1] = 105
    orders = [dict(sym="X", qty=1, price=100, reason="ENTER"),
              dict(sym="X", qty=-.9, price=104, reason="LIMIT")]
    marks, lows, gaps = path_for_day(0, 200., {}, orders, {("X", 0): bars}, 1, .001)
    assert gaps == 0
    assert marks[0] == 200.
    assert marks[1] == pytest.approx(199.9)
    assert marks[2] == pytest.approx(199.9)
    assert marks[3] == pytest.approx(199.9 + .9 * (104 * .999 - 100))
    assert lows[3] == pytest.approx(199.9)


def test_missing_bars_are_marks_only():
    bars = np.full((96, 4), 100.)
    bars[2:4] = np.nan
    bars[4, 1] = 106
    order = dict(sym="X", qty=-1, price=105., reason="LIMIT")
    marks, _, gaps = path_for_day(0, 0., {"X": 1.}, [order], {("X", 0): bars}, 0, 0.)
    assert gaps == 2
    assert list(marks[:5]) == [100., 100., 100., 100., 105.]
    bars[0] = np.nan
    with pytest.raises(ValueError, match="Missing marks"):
        path_for_day(0, 0., {"X": 1.}, [], {("X", 0): bars}, 0, 0.)


def test_execution_price_must_exist():
    bars = np.full((96, 4), 100.)
    bars[1] = np.nan
    order = dict(sym="X", qty=1, price=100., reason="ENTER")
    with pytest.raises(ValueError, match="Execution price"):
        path_for_day(0, 1000., {}, [order], {("X", 0): bars}, 1, .0015)
