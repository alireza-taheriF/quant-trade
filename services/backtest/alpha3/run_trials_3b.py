"""اجرای پیش‌ثبت فاز ۳B (بعد از دریافت داده ۱۰۰ ارز).

    python -m alpha3.run_trials_3b --store ../data-pipeline/data/ohlcv

- اگر مخزن کمتر از min_symbols_required نماد داشته باشد، اجرا نمی‌شود.
- ۸ پیکربندی × (ML و بدون مدل) در DEV → انتخاب طبق selection_rule → CONFIRM برای هر دو انتخاب.
- همه در همان دفتر آزمایش (trials.jsonl، سقف مشترک ۵۰) ثبت می‌شوند.
- گزارش: reports/alpha3b_results.json + CSV معاملات و منحنی سرمایه.

Checkpoint/Resume: خروجی walk-forward هر پیکربندی در <out>/3b_cache/ ذخیره می‌شود (نوشتن اتمی) و هر
آزمایش بلافاصله (با fsync) در دفتر ثبت می‌شود. اجرای دوباره با همان دستور، آزمایش‌های ثبت‌شده
(همان prereg_sha + phase + kind + config_hash) را دوباره ثبت نمی‌کند و پیش‌بینی‌های ذخیره‌شده را می‌خواند؛
شبیه‌سازی معاملات قطعی است، پس نتیجه یکسان است.
"""
from __future__ import annotations

import argparse
import hashlib
import json
import sys
from dataclasses import asdict, replace
from pathlib import Path

import numpy as np
import pandas as pd

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import alpha3  # noqa: E402,F401
from alpha3.barrier_theory import simulate_base_rate  # noqa: E402
from alpha3.data import load_market  # noqa: E402
from alpha3.labels import BarrierSpec  # noqa: E402
from alpha3.pipeline import Config, baseline_decisions, build_candidates, decide, evaluate, walk_forward  # noqa: E402
from alpha3.registry import DEFAULT_PATH, config_hash, deflated_sharpe, find, load, record  # noqa: E402

HERE = Path(__file__).parent
PREREG = HERE / "preregistration_3b.json"


def clean(m: dict) -> dict:
    return {k: v for k, v in m.items() if k != "daily_returns"}


def sharpe_daily(m: dict) -> float:
    return (m.get("sharpe_daily_ann") or 0.0) / np.sqrt(365)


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
    reg = Path(a.registry)
    u = pre["data"]["universe"]
    m = load_market(a.store, a.exchange, start=pre["data"]["warmup_load_start"], top_n=u["top_n"],
                    min_volume_usd=u["min_volume_usd"], min_history_days=u["min_history_days"])
    need = pre["data"]["min_symbols_required"]
    if len(m.symbols) < need:
        print(f"ABORT: {len(m.symbols)} symbols < {need} required by preregistration_3b (no trials recorded)")
        return 2
    used = len(load(reg))
    done = sum(1 for t in load(reg) if t.get("prereg_sha256") == sha)
    planned = pre["trial_budget"]["planned_3b"]
    if used + planned - done > pre["trial_budget"]["max_total"]:
        print(f"ABORT: {used} trials used + {planned} planned > budget")
        return 2
    fp = {"symbols": len(m.symbols), "h4_last": str(max(d.index.max() for d in m.h4.values()))}
    print(f"symbols={len(m.symbols)} prereg_3b={sha[:12]} registry_used={used} already_done_3b={done}", flush=True)
    cache = Path(a.out) / "3b_cache"
    cache.mkdir(parents=True, exist_ok=True)

    def cached_wf(c, cfg):
        f = cache / f"wf_{cfg.primary}_H{cfg.horizon_bars}_k{cfg.tp_atr}_{sha[:8]}.parquet"
        if f.exists():
            return pd.read_parquet(f)
        pred = walk_forward(c, cfg)
        tmp = f.with_suffix(".tmp")
        pred.to_parquet(tmp)
        tmp.replace(f)
        return pred

    def rec(entry):
        old = find(reg, prereg_sha256=sha, phase=entry["phase"], kind=entry["kind"], config_hash=entry["config_hash"])
        return old if old else record(entry, reg)
    dev, con = pre["periods"]["dev"], pre["periods"]["confirm"]
    c0 = pd.Timestamp(pre["data"]["candidate_start"], tz="UTC")
    cost_p, cost_s = pre["costs"]["primary"], pre["costs"]["survivorship_sensitivity"]
    base = Config(wf_start=dev[0], margin=0.0, fee=cost_p["fee"], slippage=cost_p["slippage"])
    g = pre["grid"]
    runs = []   # (kind, cfg, dec, ev_dev)
    for prim in g["primary"]:
        for H in g["horizon_bars"]:
            for k in g["tp_atr"]:
                cfg = replace(base, primary=prim, horizon_bars=H, tp_atr=k)
                c = build_candidates(m, cfg)
                c = c[c["t"] >= c0].reset_index(drop=True)
                pred = cached_wf(c, cfg)
                for kind, dec in (("ML", decide(pred, cfg) if len(pred) else pred), ("BASELINE", baseline_decisions(c, cfg))):
                    ev = evaluate(m, dec, cfg, *dev) if len(dec) else {"metrics": {"trades": 0}, "trades": pd.DataFrame()}
                    e = rec({"phase": "3B-DEV", "kind": kind, "config": asdict(cfg), "config_hash": config_hash({**asdict(cfg), "kind": kind}),
                                "prereg_sha256": sha, "data": fp, "candidates_total": int(len(c)),
                                "base_rate_tp_first": round(float(c[c["t"] < pd.Timestamp(dev[1], tz="UTC")]["label"].mean()), 4),
                                "metrics": clean(ev["metrics"])})
                    runs.append({"kind": kind, "cfg": cfg, "dec": dec, "ev_dev": ev, "trial": e["trial"], "cands": c})
                    print(f"trial {e['trial']:2d} {kind:8s} {prim:10s} H={H} tp_atr={k} → " + json.dumps(clean(ev["metrics"])), flush=True)

    def choose(kind):
        pool = [r for r in runs if r["kind"] == kind]
        ok = [r for r in pool if r["ev_dev"]["metrics"].get("trades", 0) >= pre["acceptance_for_paper_trading"]["at_0.3pct"]["trades_min_dev"]] or pool
        return sorted(ok, key=lambda r: (-(r["ev_dev"]["metrics"].get("sharpe_daily_ann") or -99), r["cfg"].horizon_bars, r["cfg"].tp_atr))[0]

    report = {"prereg_3b_sha256": sha, "data": fp, "chosen": {}}
    seen = set(pre["data"]["seen_symbols_phase3"])
    picked = {}
    for kind in ("ML", "BASELINE"):          # اول هر دو CONFIRM ثبت شوند، بعد DSR با همه آزمایش‌ها
        r = choose(kind)
        ev_con = evaluate(m, r["dec"], r["cfg"], *con)
        cfg = r["cfg"]
        e = rec({"phase": "3B-CONFIRM", "kind": kind, "config": asdict(cfg), "config_hash": config_hash({**asdict(cfg), "kind": kind}),
                 "prereg_sha256": sha, "data": fp, "metrics": clean(ev_con["metrics"])})
        picked[kind] = (r, ev_con, e)
    for kind in ("ML", "BASELINE"):
        r, ev_con, e = picked[kind]
        cfg, dec = r["cfg"], r["dec"]
        all_sr = [t["metrics"].get("sharpe_daily_ann", 0.0) / np.sqrt(365) for t in load(reg) if "metrics" in t]
        out = {"config": asdict(cfg), "trial_dev": r["trial"], "trial_confirm": e["trial"]}
        for per, ev, (s, en) in (("dev", r["ev_dev"], dev), ("confirm", ev_con, con)):
            mt = ev["metrics"]
            dsr = deflated_sharpe(mt["daily_returns"].to_numpy(), all_sr) if "daily_returns" in mt else {}
            alt = evaluate(m, dec, replace(cfg, fee=cost_s["fee"], slippage=cost_s["slippage"]), s, en)["metrics"]
            tr = ev["trades"]
            top3 = set(tr.groupby("sym")["pnl"].sum().nlargest(3).index) if len(tr) else set()
            no_top = evaluate(m, dec, cfg, s, en, exclude_symbols=top3)["metrics"]
            res = {"at_0.3pct": clean(mt), "dsr": dsr, "at_0.4pct": clean(alt), "without_top3": {"excluded": sorted(top3), **clean(no_top)}}
            if per == "confirm":
                res["unseen_symbols_only"] = clean(evaluate(m, dec, cfg, s, en, only_symbols=set(m.symbols) - seen)["metrics"])
            out[per] = res
        # نرخ پایه واقعی در برابر بدون لبه
        cd = r["cands"]
        atr_med = float(cd["tp_pct"].median() / cfg.tp_atr) if cfg.tp_atr else 0.0
        out["base_rate_real_dev"] = round(float(cd[(cd["t"] >= pd.Timestamp(dev[0], tz="UTC")) & (cd["t"] < pd.Timestamp(dev[1], tz="UTC"))]["label"].mean()), 4)
        out["base_rate_zero_drift"] = simulate_base_rate(max(atr_med, 0.005), BarrierSpec(tp_atr=cfg.tp_atr, horizon_bars=cfg.horizon_bars), n=5000)
        report["chosen"][kind] = out
        for per, ev in (("dev", r["ev_dev"]), ("confirm", ev_con)):
            if "equity" not in ev:
                continue
            ev["trades"].to_csv(Path(a.out) / f"alpha3b_{kind.lower()}_{per}_trades.csv", index=False)
            ev["equity"].to_csv(Path(a.out) / f"alpha3b_{kind.lower()}_{per}_equity.csv")
    # ارزش افزوده مدل: ML منهای بنچمارکِ همان پیکربندی
    ml = report["chosen"]["ML"]
    same_base = next(r for r in runs if r["kind"] == "BASELINE" and r["cfg"] == next(x for x in runs if x["trial"] == ml["trial_dev"])["cfg"])
    report["model_value_add_dev"] = {k: (ml["dev"]["at_0.3pct"].get(k) or 0) - (same_base["ev_dev"]["metrics"].get(k) or 0)
                                     for k in ("sharpe_daily_ann", "net_pnl", "profit_factor", "trades")}
    # معیارهای پذیرش
    acc = pre["acceptance_for_paper_trading"]

    def passes(out):
        res = {}
        for per in ("dev", "confirm"):
            m3, m4, d = out[per]["at_0.3pct"], out[per]["at_0.4pct"], out[per]["dsr"]
            a3 = acc["at_0.3pct"]
            res[per] = {
                "gross_edge": (m3.get("gross_edge_pct") or -1) / 100 >= a3["gross_edge_per_trade_min"],
                "profit_factor": (m3.get("profit_factor") or 0) >= a3["net_profit_factor_min"],
                "max_drawdown": abs(m3.get("max_dd_pct") or 100) / 100 <= a3["max_drawdown_max"],
                "net_pnl": (m3.get("net_pnl") or 0) > 0,
                "trades": m3.get("trades", 0) >= (a3["trades_min_dev"] if per == "dev" else a3["trades_min_confirm"]),
                "dsr": (d.get("dsr") or 0) >= a3["deflated_sharpe_min"],
                "cost_0.4": (m4.get("net_pnl") or 0) > 0 and (m4.get("profit_factor") or 0) >= acc["at_0.4pct"]["net_profit_factor_min"],
                "without_top3": (out[per]["without_top3"].get("net_pnl") or 0) > 0,
            }
        res["confirm"]["unseen_symbols"] = (out["confirm"]["unseen_symbols_only"].get("net_pnl") or 0) > 0
        res["all"] = all(all(v.values()) for v in (res["dev"], res["confirm"]))
        return res

    for kind in ("ML", "BASELINE"):
        report["chosen"][kind]["acceptance"] = passes(report["chosen"][kind])
    report["n_trials_total"] = len(load(reg))
    ok_ml, ok_b = report["chosen"]["ML"]["acceptance"]["all"], report["chosen"]["BASELINE"]["acceptance"]["all"]
    report["deploy"] = "NONE" if not (ok_ml or ok_b) else "BASELINE" if ok_b and not ok_ml else "ML" if ok_ml and not ok_b else "DECIDE_BY_RULE"
    outd = Path(a.out)
    outd.mkdir(parents=True, exist_ok=True)
    (outd / "alpha3b_results.json").write_text(json.dumps(report, ensure_ascii=False, indent=1, default=str))
    print("DEPLOY =", report["deploy"])
    return 0


if __name__ == "__main__":
    sys.exit(main())
