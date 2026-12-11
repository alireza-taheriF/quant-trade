import sys
from dataclasses import replace
from pathlib import Path

import numpy as np
import pandas as pd
import pytest

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import alpha4  # noqa: F401,E402
from alpha4.rotation import Panel, RotConfig, signals, simulate, target_weights  # noqa: E402

IDX = pd.date_range("2021-01-01", periods=120, freq="1D", tz="UTC")


def panel(closes: dict[str, np.ndarray], regime=None, opens=None) -> Panel:
    c = pd.DataFrame(closes, index=IDX)
    o = pd.DataFrame(opens, index=IDX) if opens is not None else c.shift(1).fillna(c.iloc[0])
    hi, lo = np.maximum(o, c) * 1.001, np.minimum(o, c) * 0.999
    reg = pd.Series(True if regime is None else regime, index=IDX)
    uni = pd.DataFrame(True, index=IDX, columns=c.columns)
    return Panel(o, hi, lo, c, uni, reg)


def trend(rate, n=120, start=100.0, noise=0.0, seed=0):
    rng = np.random.default_rng(seed)
    return start * np.exp(np.cumsum(rate + noise * rng.standard_normal(n)))


def cfg(**k):
    return replace(RotConfig(lookback=14, rebalance=7, top_k=2, trail_atr=1e9, band=0.0), **k)


def test_target_weights_inverse_vol_cap_and_abs_momentum():
    c = cfg(top_k=3)
    score = pd.Series({"A": 3.0, "B": 2.0, "C": 1.0, "D": -1.0})
    vol = pd.Series({"A": 0.01, "B": 0.04, "C": 0.04, "D": 0.01})
    w = target_weights(score, vol, pd.Series(True, index=score.index), c)
    assert set(w.index) == {"A", "B", "C"} and w.sum() == pytest.approx(1.0)
    assert w["A"] == pytest.approx(2 / 3) and w["B"] == pytest.approx(w["C"])   # سقف 2/K
    w2 = target_weights(pd.Series({"A": 1.0, "B": -1.0}), pd.Series({"A": 0.02, "B": 0.02}), pd.Series(True, index=["A", "B"]), c)
    assert list(w2.index) == ["A"] and w2.sum() == pytest.approx(1 / 3)        # کمتر از K مثبت → بقیه نقد


def test_signals_are_point_in_time():
    p = panel({"A": trend(0.01, noise=0.02), "B": trend(0.0, noise=0.02, seed=1)})
    s1, _, _ = signals(p, cfg())
    p.close.iloc[60] *= 3.0                       # تغییر بسته شدن روز ۶۰
    s2, _, _ = signals(p, cfg())
    assert s1.iloc[:61].equals(s2.iloc[:61])     # امتیاز روز ۶۰ و قبل از آن نباید تغییر کند
    assert not s1.iloc[61].equals(s2.iloc[61])


def test_picks_strongest_and_costs_round_trip():
    p = panel({"UP": trend(0.01, noise=0.005), "FLAT": trend(0.0, noise=0.005, seed=1), "DOWN": trend(-0.01, noise=0.005, seed=2)})
    r = simulate(p, cfg(top_k=1), "2021-02-01", "2021-04-01")
    tr = r["trades"]
    assert set(tr.sym) == {"UP"}
    assert tr.pnl.sum() == pytest.approx(tr.pnl_gross.sum() - tr.fees.sum())
    assert r["metrics"]["net_pnl"] == pytest.approx(tr.pnl.sum(), abs=0.01)   # منحنی سرمایه = جمع معاملات


def test_regime_off_goes_all_cash_next_open():
    reg = np.ones(120, bool)
    reg[70:] = False
    p = panel({"UP": trend(0.01, noise=0.005), "B": trend(0.005, noise=0.005, seed=3)}, regime=reg)
    r = simulate(p, cfg(), "2021-02-01", "2021-04-30")
    eq = r["equity"]
    off_day = IDX[70]
    assert (r["trades"].exit_time.max() == off_day) and set(r["trades"].reason) == {"REGIME_OFF"}
    assert eq.loc[off_day:].nunique() == 1        # بعد از خروج، نقد ثابت


def test_trailing_stop_exits_next_open():
    c = trend(0.01, noise=0.0)
    c[60:] = c[59] * 0.7                          # سقوط ۳۰٪ در روز ۶۰
    p = panel({"A": c, "B": trend(-0.01, seed=4)})
    r = simulate(p, cfg(top_k=1, trail_atr=3.0, rebalance=30), "2021-02-01", "2021-04-15")
    t = r["trades"]
    stop = t[t.reason == "TRAIL"]
    assert len(stop) == 1 and stop.exit_time.iloc[0] == IDX[61]   # سیگنال با بسته شدن ۶۰، خروج باز شدن ۶۱


def test_exclude_and_only_filters():
    p = panel({"UP": trend(0.01, noise=0.005), "MID": trend(0.005, noise=0.005, seed=1)})
    r = simulate(p, cfg(top_k=1), "2021-02-01", "2021-04-01", exclude={"UP"})
    assert set(r["trades"].sym) == {"MID"}
    r2 = simulate(p, cfg(top_k=1), "2021-02-01", "2021-04-01", only={"MID"})
    assert set(r2["trades"].sym) == {"MID"}


def test_runner_refuses_draft(tmp_path):
    import json
    from alpha4.run_trials_4 import PREREG, main
    d = json.loads(PREREG.read_text())
    d["status"] = "DRAFT_TEST"
    (tmp_path / "pre.json").write_text(json.dumps(d))
    assert main(["--store", str(tmp_path), "--registry", str(tmp_path / "t.jsonl"), "--prereg", str(tmp_path / "pre.json")]) == 2
    assert not (tmp_path / "t.jsonl").exists()


def test_regime_confirmation_hysteresis():
    from alpha4.rotation import confirm_regime
    raw = pd.Series([0, 1, 1, 0, 1, 1, 1, 1, 0, 1, 0, 0, 0, 0], index=IDX[:14]).astype(bool)
    out = confirm_regime(raw, 3)
    assert out.tolist() == [False] * 6 + [True] * 6 + [False] * 2   # روشن بعد از ۳ روز پیاپی، خاموش بعد از ۳ روز پیاپی
    assert confirm_regime(raw, 1).equals(raw)


# ── فاز ۵: اندازه پوزیشن ──
def test_vol_scale_math_and_reduce_only():
    from alpha4.rotation import vol_scale
    rng = np.random.default_rng(0)
    lr = pd.DataFrame({"A": rng.normal(0, 0.04, 20), "B": rng.normal(0, 0.04, 20)})
    w = pd.Series({"A": 0.5, "B": 0.5})
    k, sig = vol_scale(w, lr, cfg(target_vol=0.15))
    exp_sig = float(np.sqrt(w.to_numpy() @ (lr.cov().to_numpy() * 365) @ w.to_numpy()))
    assert sig == pytest.approx(exp_sig) and k == pytest.approx(0.15 / exp_sig)
    k2, _ = vol_scale(w * 0.3, lr * 0.01, cfg(target_vol=0.15))     # نوسان خیلی کم → اهرم نمی‌گیرد
    assert k2 == 1.0
    assert vol_scale(w, lr, cfg())[0] == 1.0                          # بدون هدف نوسان → بدون تغییر


def test_btc_core_combination():
    from alpha4.rotation import combine_core
    w = pd.Series({"BTC": 0.2, "SOL": 0.8})
    out = combine_core(w, cfg(btc_core=0.5))
    assert out["BTC"] == pytest.approx(0.6) and out["SOL"] == pytest.approx(0.4) and out.sum() == pytest.approx(1.0)
    assert combine_core(pd.Series(dtype=float), cfg(btc_core=0.5)).to_dict() == {"BTC": 0.5}
    assert combine_core(w, cfg()).equals(w)


def test_vol_target_caps_exposure_and_uses_only_past_returns():
    p = panel({"A": trend(0.01, noise=0.06), "B": trend(0.008, noise=0.06, seed=5), "BTC": trend(0.002, noise=0.02, seed=6)})
    r = simulate(p, cfg(target_vol=0.15), "2021-02-01", "2021-04-20")
    sc = r["scales"]
    assert len(sc) and (sc["exposure"] <= 1.0 + 1e-9).all() and (sc["scale"] < 1).any()
    assert ((sc["ex_ante_vol"] * sc["scale"] - 0.15).abs() < 1e-9)[sc["scale"] < 1].all()
    # تغییر بازده روز D نباید وزن روز D را عوض کند
    d0 = sc["date"].iloc[2]
    p2 = panel({k: v.copy() for k, v in {"A": p.close["A"].to_numpy(), "B": p.close["B"].to_numpy(), "BTC": p.close["BTC"].to_numpy()}.items()},
               opens={c: p.open[c].to_numpy() for c in p.open})
    p2.close.loc[d0, "A"] *= 1.5
    sc2 = simulate(p2, cfg(target_vol=0.15), "2021-02-01", "2021-04-20")["scales"]
    assert sc2.set_index("date").loc[d0, "scale"] == pytest.approx(sc.set_index("date").loc[d0, "scale"])
