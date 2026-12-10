"""اجرای پیش‌ثبت فاز ۴ (فقط بعد از تأیید معمار و قفل شدن پیش‌ثبت).

    python -m alpha4.run_trials_4 --store ../data-pipeline/data/ohlcv

- اگر status پیش‌ثبت هنوز DRAFT باشد، بدون --allow-draft اجرا نمی‌شود (برای تست مصنوعی).
- اگر مخزن کمتر از min_symbols_required نماد داشته باشد یا بودجه آزمایش کافی نباشد، متوقف می‌شود.
- ۸ پیکربندی DEV → انتخاب → ۱ CONFIRM؛ همه با fsync در trials.jsonl (سقف مشترک ۵۰).
- Resume: آزمایش‌هایی که با همان prereg_sha + phase + config_hash ثبت شده‌اند دوباره ثبت نمی‌شوند
  (شبیه‌سازی قطعی است و دوباره محاسبه می‌شود؛ هر پیکربندی چند ثانیه).
- گزارش: reports/alpha4_results.json + CSV معاملات و منحنی سرمایه.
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
PREREG = HERE / "preregistration_4.json"


def clean(m: dict) -> dict:
    return {k: v for k, v in m.items() if k != "daily_returns"}


def main(argv=None) -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--store", required=True)
    ap.add_argument("--exchange", default="binance")
    ap.add_argument("--out", default=str(HERE.parent / "reports"))
    ap.add_argument("--registry", default=str(DEFAULT_PATH))
    ap.add_argument("--prereg", default=str(PREREG))
    ap.add_argument("--allow-draft", action="store_true", help="فقط برای تست روی داده مصنوعی")
    a = ap.parse_args(argv)
    raw = Path(a.prereg).read_bytes()
    pre = json.loads(raw)
    sha = hashlib.sha256(raw).hexdigest()
    if pre.get("status", "").startswith("DRAFT") and not a.allow_draft:
        print("ABORT: preregistration_4 is still DRAFT (not approved/locked)")
        return 2
    reg = Path(a.registry)
    u = pre["data"]["universe"]
    m = load_market(a.store, a.exchange, start=pre["data"]["load_start"], top_n=u["top_n"],
                    min_volume_usd=u["min_volume_usd"], min_history_days=u["min_history_days"])
    need = pre["data"]["min_symbols_required"]
    if len(m.symbols) < need:
        print(f"ABORT: {len(m.symbols)} symbols < {need} required (no trials recorded)")
        return 2
    trials = load(reg)
    done = sum(1 for t in trials if t.get("prereg_sha256") == sha)
    planned = pre["trial_budget"]["planned_phase4"]
    if len(trials) + planned - done > pre["trial_budget"]["max_total"]:
        print(f"ABORT: {len(trials)} used + {planned - done} remaining planned > budget")
        return 2
    p = build_panel(m, pre["fixed_rules"]["regime_confirm_days"])
    fp = {"symbols": len(m.symbols), "d1_last": str(max(d.index.max() for d in m.d1.values()))}
    print(f"symbols={len(m.symbols)} prereg_4={sha[:12]} registry_used={len(trials)} already_done_4={done}", flush=True)

    def rec(entry):
        old = find(reg, prereg_sha256=sha, phase=entry["phase"], config_hash=entry["config_hash"])
        return old if old else record(entry, reg)

    cp, cs = pre["costs"]["primary"], pre["costs"]["survivorship_sensitivity"]
    base = RotConfig(fee=cp["fee"], slippage=cp["slippage"])
    dev, dev_x, con = pre["periods"]["dev"], pre["periods"]["dev_ex2021"], pre["periods"]["confirm"]
    g = pre["grid"]
    runs = []
    for L in g["lookback_days"]:
        for R in g["rebalance_days"]:
            for K in g["top_k"]:
                cfg = replace(base, lookback=L, rebalance=R, top_k=K)
                res = simulate(p, cfg, *dev)
                e = rec({"phase": "4-DEV", "kind": "ROTATION", "config": asdict(cfg), "config_hash": config_hash(asdict(cfg)),
                         "prereg_sha256": sha, "data": fp, "metrics": clean(res["metrics"])})
                runs.append({"cfg": cfg, "dev": res, "trial": e["trial"]})
                print(f"trial {e['trial']:2d} L={L} R={R} K={K} → " + json.dumps(clean(res["metrics"]), ensure_ascii=False, default=str), flush=True)

    ok = [r for r in runs if r["dev"]["metrics"]["trades"] >= pre["acceptance_for_paper_trading"]["at_0.3pct"]["trades_min_dev"]] or runs
    best = max(r["dev"]["metrics"]["sharpe_daily_ann"] for r in ok)
    tied = [r for r in ok if best - r["dev"]["metrics"]["sharpe_daily_ann"] < 0.01]
    ch = sorted(tied, key=lambda r: (-r["cfg"].rebalance, -r["cfg"].top_k, -r["cfg"].lookback))[0]
    cfg = ch["cfg"]
    res_con = simulate(p, cfg, *con)
    e = rec({"phase": "4-CONFIRM", "kind": "ROTATION", "config": asdict(cfg), "config_hash": config_hash(asdict(cfg)),
             "prereg_sha256": sha, "data": fp, "metrics": clean(res_con["metrics"])})
    all_sr = [t["metrics"].get("sharpe_daily_ann", 0.0) / np.sqrt(365) for t in load(reg) if "metrics" in t]
    alt = replace(cfg, fee=cs["fee"], slippage=cs["slippage"])
    seen = set(pre["data"]["seen_symbols_phase3"])
    out = {"prereg_4_sha256": sha, "data": fp, "config": asdict(cfg), "trial_dev": ch["trial"], "trial_confirm": e["trial"],
           "all_dev": {r["trial"]: {"L": r["cfg"].lookback, "R": r["cfg"].rebalance, "K": r["cfg"].top_k,
                                     **{k: r["dev"]["metrics"].get(k) for k in ("trades", "net_pnl", "profit_factor", "max_dd_pct", "sharpe_daily_ann")}}
                       for r in runs}}
    outd = Path(a.out)
    outd.mkdir(parents=True, exist_ok=True)
    for per, res, (s0, s1) in (("dev", ch["dev"], dev), ("confirm", res_con, con)):
        mt = res["metrics"]
        tr = res["trades"]
        top3 = set(tr.groupby("sym")["pnl"].sum().nlargest(3).index) if len(tr) else set()
        block = {"at_0.3pct": clean(mt), "dsr": deflated_sharpe(mt["daily_returns"].to_numpy(), all_sr),
                 "at_0.4pct": clean(simulate(p, alt, s0, s1)["metrics"]),
                 "without_top3": {"excluded": sorted(top3), **clean(simulate(p, cfg, s0, s1, exclude=top3)["metrics"])},
                 "yearly_return_pct": yearly(res),
                 "btc_buy_hold": btc_reference(p, s0, s1, cfg, use_regime=False),
                 "btc_regime_only": btc_reference(p, s0, s1, cfg, use_regime=True)}
        if per == "confirm":
            block["unseen_symbols_only"] = clean(simulate(p, cfg, s0, s1, only=set(m.symbols) - seen)["metrics"])
        out[per] = block
        tr.to_csv(outd / f"alpha4_{per}_trades.csv", index=False)
        res["equity"].to_csv(outd / f"alpha4_{per}_equity.csv")
    out["dev_ex2021"] = clean(simulate(p, cfg, *dev_x)["metrics"])

    acc = pre["acceptance_for_paper_trading"]
    a3 = acc["at_0.3pct"]
    res_acc = {}
    for per in ("dev", "confirm"):
        m3, m4, d = out[per]["at_0.3pct"], out[per]["at_0.4pct"], out[per]["dsr"]
        res_acc[per] = {
            "gross_edge": (m3.get("gross_edge_pct") or -1) / 100 >= a3["gross_edge_per_trade_min"],
            "profit_factor": (m3.get("profit_factor") or 0) >= a3["net_profit_factor_min"],
            "max_drawdown": abs(m3.get("max_dd_pct") or 100) / 100 <= a3["max_drawdown_max"],
            "net_pnl": (m3.get("net_pnl") or 0) > 0,
            "trades": m3.get("trades", 0) >= (a3["trades_min_dev"] if per == "dev" else a3["trades_min_confirm"]),
            "dsr": (d.get("dsr") or 0) >= a3["deflated_sharpe_min"],
            "cost_0.4": (m4.get("net_pnl") or 0) > 0 and (m4.get("profit_factor") or 0) >= acc["at_0.4pct"]["net_profit_factor_min"],
            "without_top3": (out[per]["without_top3"].get("net_pnl") or 0) > 0,
        }
    res_acc["confirm"]["unseen_symbols"] = (out["confirm"]["unseen_symbols_only"].get("net_pnl") or 0) > 0
    if "regime_concentration" in acc:
        res_acc["dev"]["dev_ex2021"] = (out["dev_ex2021"].get("net_pnl") or 0) > 0
    res_acc["all"] = all(all(v.values()) for v in (res_acc["dev"], res_acc["confirm"]))
    out["acceptance"] = res_acc
    out["n_trials_total"] = len(load(reg))
    out["deploy"] = "ROTATION" if res_acc["all"] else "NONE"
    (outd / "alpha4_results.json").write_text(json.dumps(out, ensure_ascii=False, indent=1, default=str))
    print("DEPLOY =", out["deploy"])
    return 0


if __name__ == "__main__":
    sys.exit(main())
