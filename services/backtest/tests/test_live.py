import sys
from pathlib import Path

import numpy as np
import pandas as pd

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import alpha4  # noqa: F401,E402
from alpha4 import live  # noqa: E402
from pipeline.ohlcv_store import OhlcvStore  # noqa: E402


def _store(tmp_path, syms, last_day):
    st = OhlcvStore(tmp_path, "binance")
    idx = pd.date_range("2024-01-01", last_day, freq="1D", tz="UTC")
    for s in syms:
        c = 100 * np.exp(np.cumsum(np.full(len(idx), 0.001)))
        st.append(s, "1d", pd.DataFrame({"open": c, "high": c * 1.01, "low": c * 0.99, "close": c, "volume": 1e6, "quote_volume": 5e7}, index=idx))
    return st


def test_load_daily_has_decision_row_and_no_future(tmp_path):
    st = _store(tmp_path, ["BTC", "AAA"], "2024-06-30")
    day = pd.Timestamp("2024-06-20", tz="UTC")
    m = live.load_daily(st, ["BTC", "AAA"], "2024-01-01", day, {"top_n": 100, "min_volume_usd": 2e7, "min_history_days": 90})
    assert m.d1["BTC"].index.max() == day                      # ردیف تصمیم D وجود دارد
    assert m.d1["BTC"].loc[day].isna().all()                    # ولی خالی است (داده D دیده نمی‌شود)
    assert np.isfinite(m.d1["BTC"].loc[day - pd.Timedelta(days=1), "close"])


def test_stale_data_guard(tmp_path):
    st = _store(tmp_path, ["BTC"] + [f"C{i}" for i in range(9)], "2024-06-18")
    _store(tmp_path, ["C9"], "2024-06-19")                     # فقط یک نماد کندل D−1 دارد
    day = pd.Timestamp("2024-06-20", tz="UTC")
    u = {"top_n": 100, "min_volume_usd": 2e7, "min_history_days": 90}
    m = live.load_daily(st, ["BTC"] + [f"C{i}" for i in range(10)], "2024-01-01", day, u)
    ok, why = live.data_complete(m, day)
    assert not ok and "BTC" in why
    _store(tmp_path, ["BTC"] + [f"C{i}" for i in range(10)], "2024-06-19")
    m = live.load_daily(st, ["BTC"] + [f"C{i}" for i in range(10)], "2024-01-01", day, u)
    assert live.data_complete(m, day)[0]


def test_spec_is_locked_config():
    spec, sha, cfg = live.load_spec()
    assert spec["status"] == "approved" and len(sha) == 64
    assert (cfg.lookback, cfg.rebalance, cfg.top_k, cfg.target_vol, cfg.trail_atr, cfg.band) == (14, 7, 10, 0.20, 3.0, 0.02)
    assert spec["strategy"]["regime_confirm_days"] == 3 and len(spec["strategy"]["symbols_frozen"]) == 101


def test_missing_downloads_count_against_coverage(tmp_path):
    st = _store(tmp_path, ["BTC"], "2024-06-19")
    day = pd.Timestamp("2024-06-20", tz="UTC")
    u = dict(top_n=100, min_volume_usd=2e7, min_history_days=90)
    for names in (["BTC", "ETH", "SOL"], ["ETH"]):
        m = live.load_daily(st, names, "2024-01-01", day, u)
        assert not live.data_complete(m, day)[0]
