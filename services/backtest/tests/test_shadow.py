import numpy as np
import pandas as pd
import pytest

from alpha4 import shadow
from alpha4.rotation import Panel, RotConfig


class Feed:
    def get(self, symbol, day):
        rows = np.full((96, 4), 100.)
        rows[0, 1] = 110.  # before entry
        if day.day == 2:
            rows[5, 1] = 106.
        return rows


def sample():
    days = pd.date_range(end="2026-01-03", periods=100, tz="UTC")
    close = pd.DataFrame({"BTC": np.linspace(80., 100., len(days))}, index=days)
    quotes = close*0 + 100
    on = pd.Series(days >= days[-3], index=days)
    panel = Panel(quotes, close+1, close-1, close, close > 0, on)
    cfg = RotConfig(initial=1000, top_k=5, lookback=14, target_vol=.28)
    return panel, cfg, on.astype(float), on.astype(float)*0


def test_partial_is_not_a_closed_win_and_inputs_unchanged():
    snap = sample()
    dates = snap[0].close.index
    before = snap[0].high.copy()
    run = shadow.book(snap, "five28", dates[-3], dates[-1], Feed())
    assert run["closed"] == 0 and run["win_pct"] is None
    assert [o["reason"] for o in run["fills"]] == ["ENTER", "LIMIT"]
    assert run["fills"][1]["bar"].startswith("2026-01-02 01:15")
    assert run["holdings"]["BTC"] == pytest.approx(run["fills"][0]["qty"]*.15)
    assert run["equity"] == pytest.approx(run["cash"]+100*run["holdings"]["BTC"])
    pd.testing.assert_frame_equal(snap[0].high, before)
    assert run == shadow.book(snap, "five28", dates[-3], dates[-1], Feed())


def test_complete_exit_and_no_trades_when_off():
    snap = sample()
    dates = snap[0].close.index
    snap[0].regime.iloc[-1] = False
    result = shadow.book(snap, "five28", dates[-3], dates[-1], Feed())
    assert result["closed"] == result["wins"] == 1
    assert result["holdings"] == {} and result["equity"] > 1000
    snap[0].regime[:] = False
    for name in ("vt20", "five28"):
        result = shadow.book(snap, name, dates[-3], dates[-1], Feed())
        assert not result["fills"] and result["equity"] == 1000


def test_missing_quarter_stops_book(tmp_path, monkeypatch):
    monkeypatch.setattr(shadow, "public", lambda *a, **k: [[shadow.START.value//10**6,1,1,1,1]])
    with pytest.raises(ValueError, match="Incomplete"):
        shadow.Bars(shadow.START+shadow.DAY, tmp_path).get("BTC", shadow.START)


def test_no_premature_forward_report(tmp_path):
    with pytest.raises(ValueError, match="Outside"):
        shadow.run(tmp_path, shadow.START + shadow.BAR)
