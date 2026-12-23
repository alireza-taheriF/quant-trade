from types import SimpleNamespace

import pandas as pd
import pytest

from alpha4.research70 import funding_average, gate, limit_exit


def test_gate_latches_and_fails_closed():
    dates = pd.date_range("2021", periods=8, tz="UTC")
    regime = pd.Series([False, True, True, False, True, True, False, True], index=dates)
    breadth = pd.Series([0, .70, .1, 0, .69, .9, 0, 1], index=dates)
    rates = pd.Series(.00045, index=dates[:-1])
    assert gate(regime, breadth, rates).tolist() == [False, True, True, False, False, False, False, False]


def test_funding_lag_and_gaps():
    dates = pd.date_range("2021", periods=5, tz="UTC")
    rows = [dict(fundingTime=int(t.timestamp()*1000), fundingRate=.0001)
            for t in pd.date_range("2021", periods=11, freq="8h", tz="UTC")]
    actual = funding_average(rows + rows[:1], dates)
    assert actual.iloc[3] == pytest.approx(.0003)
    assert actual.dropna().size == 1


def test_partial_exit_once_and_reset():
    high = pd.DataFrame({"X": [104, 105, 150, 150, 150]})
    pc = SimpleNamespace(p=SimpleNamespace(high=high))
    state = SimpleNamespace(peak={})
    def decide(pc, cfg, day, prices, cash, units, state):
        qty = {0: 10, 3: -2, 4: 10}.get(day)
        return ([dict(sym="X", qty=qty, price=100)] if qty else []), {}
    step = limit_exit(decide, .04, .8)
    for day, qty in enumerate([0, 10, 2, 2, 0]):
        orders, _ = step(pc, None, day, None, 0, {"X": qty}, state)
        exits = [o for o in orders if o.get("reason") == "LIMIT"]
        assert len(exits) == int(day in [1, 4])
        if exits:
            assert exits[0]["qty"] == -8
            assert exits[0]["price"] == 104
