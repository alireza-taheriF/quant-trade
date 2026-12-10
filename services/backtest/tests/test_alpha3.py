"""فاز ۳: سدها، ضد نگاه به آینده، پاکسازی walk-forward، سقف آزمایش‌ها، DSR و شبیه‌ساز."""
import json
import sys
from pathlib import Path

import numpy as np
import pandas as pd
import pytest

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import alpha3  # noqa: E402,F401
from alpha3.data import daily_universe  # noqa: E402
from alpha3.features import bar_features, primary_signal  # noqa: E402
from alpha3.labels import BarrierSpec, barrier_pcts, required_win_prob, triple_barrier, uniqueness_weights  # noqa: E402
from alpha3.pipeline import Config, fold_sets, simulate  # noqa: E402
from alpha3.regime import regime_daily  # noqa: E402
from alpha3.registry import TrialBudgetExceeded, deflated_sharpe, load, record  # noqa: E402
from engine import indicators as I  # noqa: E402


def bars(o, h, l, c, start="2024-01-01"):
    idx = pd.date_range(start, periods=len(c), freq="4h", tz="UTC")
    return pd.DataFrame({"open": o, "high": h, "low": l, "close": c, "volume": 1.0, "quote_volume": 1e6}, index=idx)


# ── سدها ──
def test_atr_scaled_barriers_with_floor_keep_2_to_1():
    tp, sl = barrier_pcts(np.array([0.005, 0.02]), BarrierSpec())
    assert tp == pytest.approx([0.03, 0.06]) and sl == pytest.approx([0.015, 0.03])
    assert required_win_prob(np.array([0.04]), np.array([0.02]))[0] == pytest.approx(0.48333, abs=1e-4)


def test_triple_barrier_order_gap_timeout_and_incomplete():
    spec = BarrierSpec(tp_atr=3.0, tp_floor=0.03, rr=2.0, horizon_bars=3)
    atr = pd.Series(0.001, index=range(8))  # کف فعال → TP 3٪، SL 1٫5٪
    # سیگنال 0: ورود 100 در کندل 1؛ کندل 2 به 103.5 می‌رسد → TP
    df = bars([100, 100, 101, 100, 100, 100, 100, 100], [100, 101, 103.5, 100, 100, 100, 100, 100],
              [100, 99.5, 100, 100, 100, 100, 100, 100], [100, 100.5, 103, 100, 100, 100, 100, 100])
    atr.index = df.index
    r = triple_barrier(df, atr, np.array([0]), spec).iloc[0]
    assert (r.label, r.reason, r.exit) == (1, "TP", pytest.approx(103.0))
    # هر دو سد در یک کندل → اول حد ضرر
    df2 = df.copy(); df2.iloc[2, df2.columns.get_loc("low")] = 98.0
    r = triple_barrier(df2, atr, np.array([0]), spec).iloc[0]
    assert (r.label, r.reason, r.exit) == (0, "SL", pytest.approx(98.5))
    # گپ زیر حد ضرر → خروج در باز شدن
    df3 = df.copy(); df3.iloc[2, df3.columns.get_indexer(["open", "high", "low", "close"])] = [97, 97.5, 96.5, 97]
    r = triple_barrier(df3, atr, np.array([0]), spec).iloc[0]
    assert (r.reason, r.exit) == ("SL", pytest.approx(97.0))
    # بدون برخورد → پایان زمان در بسته شدن t+H
    flat = bars([100] * 8, [100.5] * 8, [99.5] * 8, [100.2] * 8)
    r = triple_barrier(flat, atr.set_axis(flat.index), np.array([0]), spec).iloc[0]
    assert (r.label, r.reason, r.exit_time) == (0, "TIMEOUT", flat.index[3])
    # سد زمانی هنوز نرسیده → برچسب کنار گذاشته می‌شود
    assert triple_barrier(flat, atr.set_axis(flat.index), np.array([6]), spec).empty


def test_uniqueness_weights_overlap():
    idx = pd.date_range("2024-01-01", periods=6, freq="4h", tz="UTC")
    w = uniqueness_weights(pd.Series([idx[0], idx[0]]), pd.Series([idx[1], idx[1]]), idx)
    assert w == pytest.approx([0.5, 0.5])


# ── ضد نگاه به آینده ──
def _rand(n=900, seed=1, start="2023-01-01"):
    rng = np.random.default_rng(seed)
    c = 100 * np.exp(np.cumsum(rng.normal(0, 0.01, n)))
    o = np.r_[c[0], c[:-1]]
    return bars(o, np.maximum(o, c) * 1.004, np.minimum(o, c) * 0.996, c, start)


def _daily(df):
    return df.resample("1D").agg({"open": "first", "high": "max", "low": "min", "close": "last", "volume": "sum", "quote_volume": "sum"}).dropna()


def test_features_and_primary_point_in_time():
    df = _rand()
    d1 = _daily(df)
    t = 700
    def f(x):
        ind = I.compute_all(x)
        return bar_features(x, _daily(x), ind).iloc[: t + 1], primary_signal(x, "breakout20", ind).iloc[: t + 1]
    a, sa = f(df)
    bad = df.copy(); bad.iloc[t + 1:] *= 3
    b, sb = f(bad)
    pd.testing.assert_frame_equal(a, b)
    pd.testing.assert_series_equal(sa, sb)


def test_regime_and_universe_point_in_time():
    d = {s: _daily(_rand(n=6 * 500, seed=k, start="2022-01-01")) for k, s in enumerate(["BTC", "ETH", "SOL"])}
    for x in d.values():
        x["quote_volume"] = 5e7
    u = daily_universe(d, min_volume_usd=1e7, min_history_days=30)
    r = regime_daily(d, u)
    cut = u.index[400]
    bad = {s: x.copy() for s, x in d.items()}
    for x in bad.values():
        x.loc[x.index >= cut, ["open", "high", "low", "close"]] *= 5
        x.loc[x.index >= cut, "quote_volume"] = 1.0
    u2 = daily_universe(bad, min_volume_usd=1e7, min_history_days=30)
    r2 = regime_daily(bad, u2)
    # روز cut از داده تا cut−1 ساخته می‌شود → تا خود cut یکسان
    pd.testing.assert_frame_equal(u.loc[:cut], u2.loc[:cut])
    pd.testing.assert_frame_equal(r.loc[:cut], r2.loc[:cut])
    assert r["on"].dtype == bool


def test_purged_fold_sets():
    t = pd.date_range("2022-01-01", periods=1000, freq="12h", tz="UTC")
    c = pd.DataFrame({"t": t, "exit_time": t + pd.Timedelta(days=2), "label": np.arange(1000) % 2, "w": 1.0})
    cfg = Config(min_train=100, embargo_days=2)
    a = pd.Timestamp("2022-12-01", tz="UTC")
    fit, cal = fold_sets(c, a, cfg)
    emb = pd.Timedelta(days=2)
    assert (cal["exit_time"] < a - emb).all() and (fit["exit_time"] < a - emb).all()
    assert fit["exit_time"].max() < cal["t"].min() - emb        # پاکسازی بین fit و cal
    assert fit["t"].max() < cal["t"].min()


# ── دفتر آزمایش و DSR ──
def test_trial_cap_is_hard(tmp_path):
    p = tmp_path / "trials.jsonl"
    for i in range(50):
        record({"config": {"i": i}}, path=p)
    with pytest.raises(TrialBudgetExceeded):
        record({"config": {"i": 50}}, path=p)
    assert len(load(p)) == 50 and load(p)[-1]["trial"] == 50


def test_deflated_sharpe_penalises_many_trials():
    rng = np.random.default_rng(0)
    r = rng.normal(0.001, 0.01, 500)
    one = deflated_sharpe(r, [0.1])
    many = deflated_sharpe(r, list(rng.normal(0, 0.05, 40)))
    assert one["dsr"] > many["dsr"] and many["sr0"] > 0


# ── شبیه‌ساز ──
def test_simulate_costs_and_mark_to_market_drawdown():
    idx = pd.date_range("2024-01-01", periods=6, freq="4h", tz="UTC")
    closes = {"X": pd.Series([100, 100, 80, 90, 110, 110], index=idx, dtype=float)}
    dec = pd.DataFrame([{"sym": "X", "t": idx[0], "entry_time": idx[1], "exit_time": idx[4], "entry": 100.0, "exit": 110.0,
                         "reason": "TP", "ret_gross": 0.10, "p": 0.6, "p_req": 0.48, "take": True, "priority": 0.12}])
    cfg = Config(alloc=1.0, max_positions=1)
    eq, tr = simulate(dec, cfg, closes)
    side = 0.0015
    assert tr.iloc[0]["net_ret"] == pytest.approx(1.10 * (1 - side) ** 2 - 1)
    # افت روی کندل ۸۰ دیده می‌شود (ارزش‌گذاری لحظه‌ای، نه قیمت ورود)
    assert eq.min() == pytest.approx(10_000 * (1 - side) * 0.8)


# ── فاز ۳B ──
def test_baseline_takes_every_regime_on_candidate_after_wf_start():
    from alpha3.pipeline import baseline_decisions
    t = pd.date_range("2020-12-30", periods=6, freq="1D", tz="UTC")
    c = pd.DataFrame({"t": t, "tp_pct": 0.06, "sl_pct": 0.03, "regime_on": [True, True, True, False, True, False], "ret_6": [1, 2, 3, 4, 5, 6.0]})
    d = baseline_decisions(c, Config(wf_start="2021-01-01"))
    assert len(d) == 4 and d["take"].tolist() == [True, False, True, False]
    assert d["p"].isna().all() and d["p_req"].iloc[0] == pytest.approx((0.009 + 0.03) / 0.09)


def test_evaluate_uses_full_calendar_and_cost_override():
    from alpha3.data import Market
    from alpha3.pipeline import evaluate
    idx = pd.date_range("2024-01-01", periods=6 * 60, freq="4h", tz="UTC")
    px = pd.DataFrame({"open": 100.0, "high": 100.0, "low": 100.0, "close": 100.0}, index=idx)
    px.loc[idx[20]:, ["open", "high", "low", "close"]] = 110.0
    m = Market({"X": px}, {}, pd.DataFrame())
    dec = pd.DataFrame([{"sym": "X", "t": idx[0], "entry_time": idx[1], "exit_time": idx[20], "entry": 100.0, "exit": 110.0,
                         "reason": "TP", "ret_gross": 0.10, "tp_pct": 0.1, "sl_pct": 0.05, "p": 0.6, "p_req": 0.4, "take": True, "priority": 0.2}])
    cfg = Config(alloc=1.0, max_positions=1)
    a = evaluate(m, dec, cfg, "2024-01-01", "2024-03-01")
    b = evaluate(m, dec, Config(alloc=1.0, max_positions=1, fee=0.001, slippage=0.001), "2024-01-01", "2024-03-01")
    assert a["metrics"]["days"] == 60 and len(a["equity"]) == 60          # همه روزهای تقویم، نه فقط روزهای فعال
    assert a["equity"].iloc[0] == pytest.approx(10_000, rel=0.002) and a["equity"].iloc[-1] == a["equity"].iloc[10]
    assert b["metrics"]["net_pnl"] < a["metrics"]["net_pnl"]
    assert evaluate(m, dec, cfg, "2024-01-01", "2024-03-01", exclude_symbols={"X"})["metrics"]["trades"] == 0


def test_zero_drift_base_rate_never_exceeds_one_third_by_much():
    from alpha3.barrier_theory import simulate_base_rate
    r = simulate_base_rate(0.025, BarrierSpec(tp_atr=3.0, horizon_bars=60), n=3000)
    assert 0.30 <= r["base_rate_tp_first"] <= 0.38 and r["timeout"] < 0.02


def test_3b_refuses_small_store(tmp_path):
    from alpha3.run_trials_3b import main
    import shutil
    # فروشگاه کوچک مصنوعی با ۳ نماد → اجرا متوقف، هیچ آزمایشی ثبت نمی‌شود
    sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "data-pipeline"))
    from pipeline.ohlcv_store import OhlcvStore
    st = OhlcvStore(tmp_path, "binance")
    idx = pd.date_range("2019-01-01", periods=3000, freq="4h", tz="UTC")
    for s in ("BTC", "AAA", "BBB"):
        df = pd.DataFrame({"open": 1.0, "high": 1.01, "low": 0.99, "close": 1.0, "volume": 1.0, "quote_volume": 5e7}, index=idx)
        st.append(s, "4h", df)
        st.append(s, "1d", df.resample("1D").agg({"open": "first", "high": "max", "low": "min", "close": "last", "volume": "sum", "quote_volume": "sum"}))
    reg = tmp_path / "t.jsonl"
    assert main(["--store", str(tmp_path), "--registry", str(reg), "--out", str(tmp_path / "o")]) == 2
    assert not reg.exists()
