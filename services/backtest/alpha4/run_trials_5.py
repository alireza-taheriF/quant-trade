"""اجرای پیش‌ثبت فاز ۵ (Risk Scaling روی سیگنال قفل‌شده فاز ۴).

    python -m alpha4.run_trials_5 --store ../data-pipeline/data/ohlcv

۳ پیکربندی DEV → انتخاب → ۱ CONFIRM؛ ثبت با fsync در trials.jsonl؛ resume بدون ثبت تکراری.
گزارش: reports/alpha5_results.json + CSV معاملات، منحنی سرمایه و مقیاس‌ها.
"""
from __future__ import annotations

import argparse
import hashlib
import json
import sys
from dataclasses import asdict, replace
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import alpha4  # noqa: E402,F401
from alpha3.data import load_market  # noqa: E402
from alpha3.registry import DEFAULT_PATH, config_hash, deflated_sharpe, find, load, record  # noqa: E402
from alpha4.rotation import RotConfig, btc_reference, build_panel, simulate, yearly  # noqa: E402

HERE = Path(__file__).parent
PREREG = HERE / "preregistration_5.json"
KEYS = ("trades", "net_pnl", "cagr_pct", "profit_factor", "gross_edge_pct", "max_dd_pct", "sharpe_daily_ann",
        "fees_paid", "turnover_x_avg_equity_per_year", "fees_pct_avg_equity_per_year", "avg_exposure_at_rebalance",
        "median_hold_days", "win_rate_pct", "exit_reasons")


def clean(m: dict) -> dict:
    return {k: v for k, v in m.items() if k != "daily_returns"}


def gate(per: str, b: dict, g: dict) -> dict:
    m4 = b["at_0.4pct"]
    out = {"max_drawdown": abs(b["at_0.3pct"].get("max_dd_pct") or 100) / 100 <= g["max_drawdown_max"],
           "net_pnl_0.4": (m4.get("net_pnl") or 0) > 0,
           "profit_factor_0.4": (m4.get("profit_factor") or 0) >= g["at_0.4pct"]["net_profit_factor_min"],
           "without_top3": (b["without_top3"].get("net_pnl") or 0) > 0}
    if per == "dev":
        out["dev_ex2021"] = (b["dev_ex2021"].get("net_pnl") or 0) > 0
    return out


def main(argv=None) -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--store", required=True)
    ap.add_argument("--exchange", default="binance")
    ap.add_argument("--out", default=str(HERE.parent / "reports"))
    ap.add_argument("--registry", default=str(DEFAULT_PATH))
    ap.add_argument("--prereg", default=str(PREREG))
    a = ap.parse_args(argv)
    raw = Path(a.prereg).read_bytes()
    pre = json.loads(raw)
    sha = hashlib.sha256(raw).hexdigest()
    if pre.get("status") != "approved":
        print("ABORT: preregistration_5 not approved")
        return 2
    reg = Path(a.registry)
    u = pre["data"]["universe"]
    m = load_market(a.store, a.exchange, start=pre["data"]["load_start"], top_n=u["top_n"],
                    min_volume_usd=u["min_volume_usd"], min_history_days=u["min_history_days"])
    if len(m.symbols) < pre["data"]["min_symbols_required"]:
        print(f"ABORT: {len(m.symbols)} symbols < required")
        return 2
    trials = load(reg)
    done = sum(1 for t in trials if t.get("prereg_sha256") == sha)
    planned = pre["trial_budget"]["planned_phase5"]
    if len(trials) + planned - done > pre["trial_budget"]["max_total"]:
        print("ABORT: trial budget")
        return 2
    fz = pre["base_signal"]["frozen"]
    p = build_panel(m, 3)
    fp = {"symbols": len(m.symbols), "d1_last": str(max(d.index.max() for d in m.d1.values()))}
    print(f"symbols={len(m.symbols)} prereg_5={sha[:12]} registry_used={len(trials)} already_done_5={done}", flush=True)
    cp, cs = pre["costs"]["primary"], pre["costs"]["survivorship_sensitivity"]
    base = RotConfig(lookback=fz["lookback"], rebalance=fz["rebalance"], top_k=fz["top_k"], weighting=fz["weighting"],
                     cap_mult=fz["cap_mult"], abs_momentum=fz["abs_momentum"], trail_atr=fz["trail_atr"],
                     atr_len=fz["atr_len"], band=fz["band"], fee=cp["fee"], slippage=cp["slippage"])
    per = pre["periods"]
    seen = set(pre["data"]["seen_symbols_phase3"])
    g = pre["paper_trading_gate"]
    outd = Path(a.out)
    outd.mkdir(parents=True, exist_ok=True)

    def rec(entry):
        old = find(reg, prereg_sha256=sha, phase=entry["phase"], config_hash=entry["config_hash"])
        return old if old else record(entry, reg)

    def block(cfg, s0, s1, res, dev_period):
        tr = res["trades"]
        top3 = set(tr.groupby("sym")["pnl"].sum().nlargest(3).index) if len(tr) else set()
        b = {"at_0.3pct": clean(res["metrics"]),
             "at_0.4pct": clean(simulate(p, replace(cfg, fee=cs["fee"], slippage=cs["slippage"]), s0, s1)["metrics"]),
             "without_top3": {"excluded": sorted(top3), **clean(simulate(p, cfg, s0, s1, exclude=top3)["metrics"])},
             "yearly_return_pct": yearly(res)}
        if dev_period:
            b["dev_ex2021"] = clean(simulate(p, cfg, *per["dev_ex2021"])["metrics"])
        return b

    runs = []
    for c in pre["configs"]:
        cfg = replace(base, target_vol=c["target_vol"], btc_core=c["btc_core"])
        res = simulate(p, cfg, *per["dev"])
        e = rec({"phase": "5-DEV", "kind": c["id"], "config": asdict(cfg), "config_hash": config_hash(asdict(cfg)),
                 "prereg_sha256": sha, "data": fp, "metrics": clean(res["metrics"])})
        b = block(cfg, *per["dev"], res, True)
        runs.append({"id": c["id"], "cfg": cfg, "res": res, "block": b, "gate": gate("dev", b, g), "trial": e["trial"]})
        print(f"trial {e['trial']:2d} {c['id']:11s} → " + json.dumps({k: res['metrics'].get(k) for k in KEYS}, ensure_ascii=False, default=str), flush=True)

    sh = lambda r: r["res"]["metrics"]["sharpe_daily_ann"]
    pool = ([r for r in runs if all(r["gate"].values())]
            or [r for r in runs if r["gate"]["max_drawdown"]] or runs)
    best = max(sh(r) for r in pool)
    ch = sorted([r for r in pool if best - sh(r) < 0.01], key=lambda r: (r["cfg"].target_vol, r["cfg"].btc_core))[0]
    cfg = ch["cfg"]
    res_c = simulate(p, cfg, *per["confirm"])
    e = rec({"phase": "5-CONFIRM", "kind": ch["id"], "config": asdict(cfg), "config_hash": config_hash(asdict(cfg)),
             "prereg_sha256": sha, "data": fp, "metrics": clean(res_c["metrics"])})
    bc = block(cfg, *per["confirm"], res_c, False)
    bc["unseen_symbols_only"] = clean(simulate(p, cfg, *per["confirm"], only=set(m.symbols) - seen)["metrics"])
    all_sr = [t["metrics"].get("sharpe_daily_ann", 0.0) / np.sqrt(365) for t in load(reg) if "metrics" in t]
    out = {"prereg_5_sha256": sha, "data": fp, "chosen": ch["id"], "config": asdict(cfg), "trial_dev": ch["trial"],
           "trial_confirm": e["trial"],
           "all_dev": {r["id"]: {"trial": r["trial"], "gate": r["gate"], **{k: r["res"]["metrics"].get(k) for k in KEYS},
                                 "at_0.4pct": {k: r["block"]["at_0.4pct"].get(k) for k in ("net_pnl", "profit_factor")},
                                 "without_top3": {k: r["block"]["without_top3"].get(k) for k in ("excluded", "net_pnl")},
                                 "dev_ex2021": {k: r["block"]["dev_ex2021"].get(k) for k in ("net_pnl", "max_dd_pct", "sharpe_daily_ann")}}
                       for r in runs}}
    for name, res, b, (s0, s1) in (("dev", ch["res"], ch["block"], per["dev"]), ("confirm", res_c, bc, per["confirm"])):
        b["dsr"] = deflated_sharpe(res["metrics"]["daily_returns"].to_numpy(), all_sr)
        b["btc_buy_hold"] = btc_reference(p, s0, s1, cfg, use_regime=False)
        b["btc_regime_only"] = btc_reference(p, s0, s1, cfg, use_regime=True)
        out[name] = b
        res["trades"].to_csv(outd / f"alpha5_{name}_trades.csv", index=False)
        res["equity"].to_csv(outd / f"alpha5_{name}_equity.csv")
        res["scales"].to_csv(outd / f"alpha5_{name}_scales.csv", index=False)
    out["gate"] = {"dev": ch["gate"], "confirm": gate("confirm", bc, g)}
    out["gate"]["all"] = all(all(v.values()) for v in out["gate"].values())
    out["n_trials_total"] = len(load(reg))
    out["verdict"] = "START_PAPER_TRADING_1000" if out["gate"]["all"] else "REJECT"
    (outd / "alpha5_results.json").write_text(json.dumps(out, ensure_ascii=False, indent=1, default=str))
    print("VERDICT =", out["verdict"])
    return 0


if __name__ == "__main__":
    sys.exit(main())
