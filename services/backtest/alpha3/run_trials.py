"""اجرای آزمایش‌های پیش‌ثبت‌شده فاز ۳.

    python -m alpha3.run_trials --store /path/to/ohlcv            # همه ۱۲ پیکربندی DEV + انتخاب + CONFIRM

- پیکربندی‌ها فقط از preregistration.json (هش در هر خط دفتر ثبت می‌شود).
- هر پیکربندی در trials.jsonl ثبت می‌شود (سقف سخت ۵۰). فقط معیارهای DEV ثبت و چاپ می‌شوند.
- انتخاب با selection_rule؛ سپس CONFIRM فقط برای پیکربندی انتخاب‌شده (آزمایش سیزدهم).
- خروجی: reports/alpha3_results.json + معاملات و منحنی سرمایه CSV.
"""
from __future__ import annotations

import argparse
import hashlib
import json
import sys
from dataclasses import asdict, replace
from pathlib import Path

import pandas as pd

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import alpha3  # noqa: E402,F401
from alpha3.data import load_market  # noqa: E402
from alpha3.pipeline import Config, build_candidates, decide, evaluate, walk_forward  # noqa: E402
from alpha3.registry import DEFAULT_PATH, config_hash, deflated_sharpe, load, record  # noqa: E402

HERE = Path(__file__).parent
PREREG = HERE / "preregistration.json"


def clean(m: dict) -> dict:
    return {k: v for k, v in m.items() if k != "daily_returns"}


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--store", required=True)
    ap.add_argument("--exchange", default="binance")
    ap.add_argument("--out", default=str(HERE.parent / "reports"))
    ap.add_argument("--registry", default=str(DEFAULT_PATH))
    a = ap.parse_args()
    raw = PREREG.read_bytes()
    pre = json.loads(raw)
    prereg_sha = hashlib.sha256(raw).hexdigest()
    reg_path = Path(a.registry)
    u = pre["data"]["universe"]
    m = load_market(a.store, a.exchange, start=pre["data"]["warmup_load_start"], top_n=u["top_n"],
                    min_volume_usd=u["min_volume_usd"], min_history_days=u["min_history_days"])
    fp = {"symbols": sorted(m.symbols), "h4_last": str(max(d.index.max() for d in m.h4.values()))}
    print(f"symbols={len(m.symbols)} {fp['symbols']} prereg={prereg_sha[:12]}", flush=True)
    dev_s, dev_e = pre["periods"]["dev"]
    con_s, con_e = pre["periods"]["confirm"]
    cand_start = pd.Timestamp(pre["data"]["candidate_start"], tz="UTC")
    base = Config(wf_start=dev_s)
    cache: dict = {}
    wf_cache: dict = {}   # مدل به margin وابسته نیست؛ فقط قاعده تصمیم. پس هر (قاعده، افق) یک walk-forward
    results = []
    g = pre["grid"]
    for prim in g["primary"]:
        for H in g["horizon_bars"]:
            key = (prim, H)
            cfg0 = replace(base, primary=prim, horizon_bars=H)
            if key not in cache:
                c = build_candidates(m, cfg0)
                cache[key] = c[c["t"] >= cand_start].reset_index(drop=True)
                wf_cache[key] = walk_forward(cache[key], cfg0)
            for mg in g["margin"]:
                cfg = replace(cfg0, margin=mg)
                pred = wf_cache[key]
                out = {"pred": decide(pred, cfg) if len(pred) else pred}
                ev = evaluate(m, out["pred"], cfg, dev_s, dev_e) if len(out["pred"]) else {"metrics": {"trades": 0}, "trades": pd.DataFrame(), "equity": pd.Series(dtype=float)}
                met = ev["metrics"]
                entry = record({"phase": "DEV", "config": asdict(cfg), "config_hash": config_hash(asdict(cfg)), "prereg_sha256": prereg_sha,
                                "data": fp, "candidates_total": int(len(cache[key])), "metrics": clean(met)}, reg_path)
                results.append((cfg, out, ev, entry))
                print(f"trial {entry['trial']:2d} {prim:10s} H={H:2d} m={mg:.2f} → " + json.dumps(clean(met)), flush=True)

    # انتخاب طبق قاعده پیش‌ثبت‌شده
    ok = [r for r in results if r[2]["metrics"].get("trades", 0) >= 60]
    pool = ok or results
    chosen = sorted(pool, key=lambda r: (-(r[2]["metrics"].get("sharpe_daily_ann") or -99), r[0].horizon_bars, -r[0].margin))[0]
    cfg, out, ev_dev, _ = chosen
    dev_sharpes = [(r[2]["metrics"].get("sharpe_daily_ann") or 0.0) / (365 ** 0.5) for r in results]
    dsr_dev = deflated_sharpe(ev_dev["metrics"]["daily_returns"].to_numpy(), dev_sharpes) if "daily_returns" in ev_dev["metrics"] else {}
    ev_con = evaluate(m, out["pred"], cfg, con_s, con_e)
    con_sharpes = dev_sharpes + [(ev_con["metrics"].get("sharpe_daily_ann") or 0.0) / (365 ** 0.5)]
    dsr_con = deflated_sharpe(ev_con["metrics"]["daily_returns"].to_numpy(), con_sharpes) if "daily_returns" in ev_con["metrics"] else {}
    entry = record({"phase": "CONFIRM", "config": asdict(cfg), "config_hash": config_hash(asdict(cfg)), "prereg_sha256": prereg_sha,
                    "data": fp, "metrics": clean(ev_con["metrics"])}, reg_path)
    print(f"trial {entry['trial']:2d} CONFIRM → " + json.dumps(clean(ev_con["metrics"])), flush=True)

    # پایه: نگه‌داری BTC در همان دوره‌ها
    btc = m.h4["BTC"]["close"]
    hold = {k: round(10_000 * float(btc[btc.index < pd.Timestamp(e, tz="UTC")].iloc[-1] / btc[btc.index >= pd.Timestamp(s, tz="UTC")].iloc[0]), 2)
            for k, (s, e) in {"dev": (dev_s, dev_e), "confirm": (con_s, con_e)}.items()}
    # بررسی معیارهای پذیرش
    acc = pre["acceptance_for_paper_trading"]

    def check(mt, dsr):
        return {
            "gross_edge": (mt.get("gross_edge_pct") or -1) / 100 >= acc["gross_edge_per_trade_min"],
            "profit_factor": (mt.get("profit_factor") or 0) >= acc["net_profit_factor_min"],
            "max_drawdown": abs(mt.get("max_dd_pct") or 100) / 100 <= acc["max_drawdown_max"],
            "deflated_sharpe": (dsr.get("dsr") or 0) >= acc["deflated_sharpe_min"],
            "net_pnl_positive": (mt.get("net_pnl") or 0) > 0,
        }
    c_dev, c_con = check(ev_dev["metrics"], dsr_dev), check(ev_con["metrics"], dsr_con)
    total_trades = ev_dev["metrics"].get("trades", 0) + ev_con["metrics"].get("trades", 0)
    verdict = all(c_dev.values()) and all(c_con.values()) and total_trades >= acc["trades_min_total_dev_plus_confirm"]

    regime = out["pred"]
    on_share = {k: round(100 * float(regime[(regime["t"] >= pd.Timestamp(s, tz="UTC")) & (regime["t"] < pd.Timestamp(e, tz="UTC"))]["regime_on"].mean()), 1)
                for k, (s, e) in {"dev": (dev_s, dev_e), "confirm": (con_s, con_e)}.items()}
    report = {
        "prereg_sha256": prereg_sha, "data": fp, "chosen": asdict(cfg), "n_trials": len(load(reg_path)),
        "dev": {**clean(ev_dev["metrics"]), "dsr": dsr_dev, "acceptance": c_dev},
        "confirm": {**clean(ev_con["metrics"]), "dsr": dsr_con, "acceptance": c_con},
        "btc_hold_final": hold, "candidates_regime_on_pct": on_share,
        "total_trades": total_trades, "accept_for_paper_trading": verdict,
        "all_dev_trials": [{"trial": r[3]["trial"], "primary": r[0].primary, "H": r[0].horizon_bars, "margin": r[0].margin, **clean(r[2]["metrics"])} for r in results],
    }
    outd = Path(a.out)
    outd.mkdir(parents=True, exist_ok=True)
    (outd / "alpha3_results.json").write_text(json.dumps(report, ensure_ascii=False, indent=1, default=str))
    for k, ev in (("dev", ev_dev), ("confirm", ev_con)):
        if len(ev["trades"]):
            cols = ["sym", "t", "entry_time", "exit_time", "entry", "exit", "reason", "tp_pct", "sl_pct", "p", "p_req", "ret_gross", "net_ret", "pnl", "notional"]
            ev["trades"][cols].to_csv(outd / f"alpha3_{k}_trades.csv", index=False)
            ev["equity"].resample("1D").last().ffill().to_csv(outd / f"alpha3_{k}_equity.csv", header=["equity"])
    print("VERDICT accept_for_paper_trading =", verdict)
    print(json.dumps({k: report[k] for k in ("dev", "confirm")}, ensure_ascii=False, default=str)[:3000])


if __name__ == "__main__":
    main()
