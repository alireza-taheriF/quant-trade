"""ممیزی آزمون Paper Trading VT20 در برابر معیارهای قفل‌شده paper_vt20.json.

    DATABASE_URL=... python -m alpha4.paper_audit [--store data/ohlcv-live] [--bot <id>]

خروجی: reports/paper_audit_<bot>.json و خلاصه فارسی؛ هر معیار PASS / FAIL / PENDING.
واگرایی: شبیه‌ساز بک‌تست از روز شروع آزمون با کندل‌های واقعی همان دوره (سرمایه = بودجه) اجرا می‌شود و
Equity پایان هر هفته با Equity ربات (آخرین ثبت روز) مقایسه می‌شود.
"""
from __future__ import annotations

import argparse
import json
import os
import sys
from dataclasses import replace
from pathlib import Path

import pandas as pd

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import alpha4  # noqa: E402,F401
from alpha4 import live  # noqa: E402
from alpha4.rotation import build_panel, simulate  # noqa: E402
from pipeline.ohlcv_store import OhlcvStore  # noqa: E402

MARKET_ERRORS = ("PRICE_MOVED",)


def audit(conn, store_root: str, bot: str | None = None) -> dict:
    spec, sha, cfg = live.load_spec()
    crit = spec["test"]["acceptance_for_first_real_money_stage_1000"]
    with conn.cursor() as cur:
        cur.execute("SELECT id, capital_budget_usdt, status, paused_reason FROM copy_subscriptions WHERE strategy_key='VT20' "
                    + ("AND id=%s" if bot else "ORDER BY created_at DESC LIMIT 1"), (bot,) if bot else ())
        r = cur.fetchone()
        if not r:
            raise SystemExit("no VT20 bot")
        bot, budget, status, paused = str(r[0]), float(r[1]), r[2], r[3]
        cur.execute("SELECT MIN(day_utc), MAX(day_utc), COUNT(*) FROM rotation_decisions WHERE subscription_id=%s AND status IN ('DONE','PARTIAL')", (bot,))
        d0, d1, ndone = cur.fetchone()
        cur.execute("SELECT DISTINCT strategy_sha256 FROM rotation_decisions WHERE subscription_id=%s", (bot,))
        shas = [x[0] for x in cur.fetchall()]
        cur.execute("SELECT kind, COUNT(*) FROM bot_risk_events WHERE subscription_id=%s GROUP BY 1", (bot,))
        events = dict(cur.fetchall())
        cur.execute("SELECT status, error, COUNT(*) FROM rotation_orders WHERE subscription_id=%s AND status IN ('FAILED','SKIPPED') GROUP BY 1,2", (bot,))
        bad = [{"status": s, "error": e, "n": n} for s, e, n in cur.fetchall()]
        cur.execute("SELECT COUNT(*) - COUNT(DISTINCT (day_utc, seq)) FROM rotation_orders WHERE subscription_id=%s", (bot,))
        dup = cur.fetchone()[0]
        cur.execute("""SELECT side, fill_qty*fill_price AS notional, fill_price/ref_price AS r, fee_usdt FROM rotation_orders
                        WHERE subscription_id=%s AND status='FILLED'""", (bot,))
        fills = pd.DataFrame(cur.fetchall(), columns=["side", "notional", "r", "fee"]).astype({"notional": float, "r": float, "fee": float})
        cur.execute("SELECT day_utc, last_equity_usdt, min_equity_usdt, max_equity_usdt FROM bot_equity_daily WHERE subscription_id=%s ORDER BY day_utc", (bot,))
        eq = pd.DataFrame(cur.fetchall(), columns=["day", "last", "min", "max"])
        cur.execute("SELECT COUNT(*) FILTER (WHERE regime_changed='ON'), COUNT(*) FILTER (WHERE regime_changed='OFF'), "
                    "BOOL_OR(regime_on) FROM rotation_decisions WHERE subscription_id=%s", (bot,))
        n_on, n_off, ever_on = cur.fetchone()
    out: dict = {"bot": bot, "status": status, "paused_reason": paused, "spec_sha256": sha, "decision_shas": shas,
                 "start_day": str(d0) if d0 else None, "last_day": str(d1) if d1 else None, "decisions_executed": ndone}
    days = (pd.Timestamp(d1) - pd.Timestamp(d0)).days + 1 if d0 else 0
    out["days_elapsed"] = days
    # توقف اضطراری
    exec_err = [b for b in bad if b["status"] == "FAILED" and not str(b["error"]).startswith(MARKET_ERRORS)]
    emergency = {"kill_switch": events.get("KILL_SWITCH", 0), "accounting_mismatch": events.get("ACCOUNTING_MISMATCH", 0),
                 "duplicate_orders": int(dup), "execution_errors": sum(b["n"] for b in exec_err), "spec_changed": len(set(shas) - {sha})}
    out["emergency"] = emergency
    # افت حداکثر (کمینه دقیقه‌ای روز نسبت به بیشینه قبلی)
    mdd = 0.0
    if len(eq):
        e = eq.astype({"last": float, "min": float, "max": float})
        peak = budget
        for _, row in e.iterrows():
            mdd = max(mdd, 1 - row["min"] / max(peak, row["min"]))
            peak = max(peak, row["max"])
        last_eq = float(e["last"].iloc[-1])
    else:
        last_eq = budget
    out["max_drawdown"] = round(mdd, 5)
    out["net_pnl_usdt"] = round(last_eq - budget, 4)
    # هزینه هر طرف
    if len(fills):
        adverse = fills.apply(lambda x: (x.r - 1) if x.side == "BUY" else (1 - x.r), axis=1)
        cps = float(((adverse * fills.notional) + fills.fee).sum() / fills.notional.sum())
    else:
        cps = None
    out["cost_per_side"] = cps
    out["regime"] = {"turned_on": n_on, "turned_off": n_off, "ever_on": bool(ever_on)}
    # واگرایی شبیه‌ساز / runner
    div = None
    if d0 and len(eq) > 7:
        last = pd.Timestamp(d1, tz="UTC") + pd.Timedelta(days=1)
        start = spec["strategy"]["universe"]["history_start"]
        tmp = None
        if store_root is None:                     # بدون مخزن ماندگار (GitHub Actions): ۴۰۰ روز قبل از شروع آزمون تا امروز از API
            import tempfile

            tmp = tempfile.TemporaryDirectory()
            store_root = tmp.name
            start = str((pd.Timestamp(d0, tz="UTC") - pd.Timedelta(days=400)).date())
            live.refresh_store(OhlcvStore(store_root, "binance"), spec["strategy"]["symbols_frozen"], live.make_client(),
                               int(last.value // 1_000_000), since=start)
        store = OhlcvStore(store_root, "binance")
        m = live.load_daily(store, spec["strategy"]["symbols_frozen"], start, last, spec["strategy"]["universe"])
        p = build_panel(m, spec["strategy"]["regime_confirm_days"])
        sim = simulate(p, replace(cfg, initial=budget), str(d0), str(last.date()))["equity"].iloc[:-1]
        e = eq.assign(day=pd.to_datetime(eq["day"]).dt.tz_localize("UTC")).set_index("day")["last"].astype(float)
        j = pd.concat([e.rename("bot"), sim.rename("sim")], axis=1).dropna()
        wk = j.iloc[6::7]
        div = {"weekly_max_rel_diff": float((wk.bot / wk.sim - 1).abs().max()) if len(wk) else None, "weeks": len(wk),
               "final_bot": float(j.bot.iloc[-1]), "final_sim": float(j.sim.iloc[-1])}
    out["divergence"] = div
    # حکم هر معیار
    done = days >= spec["test"]["min_duration_days"]
    v = {}
    v["emergency_clear"] = "PASS" if not any(emergency.values()) else "FAIL"
    v["1_no_execution_errors_or_divergence"] = (
        "FAIL" if emergency["execution_errors"] or emergency["duplicate_orders"] or emergency["accounting_mismatch"]
        or (div and div["weekly_max_rel_diff"] is not None and div["weekly_max_rel_diff"] > 0.01) else ("PASS" if done else "PENDING"))
    v["2_max_drawdown_lt_12pct"] = "FAIL" if mdd >= crit["2_max_drawdown_lt"] else ("PASS" if done else "PENDING")
    v["3_costs_0.15_to_0.20pct_per_side"] = ("PENDING" if cps is None or not done else ("FAIL" if cps > 0.0020 else "PASS"))
    if not done:
        v["4_net_pnl_positive"] = "PENDING"
    elif not ever_on:
        v["4_net_pnl_positive"] = "EXTEND (رژیم کل دوره خاموش: تمدید تا یک چرخه کامل)" if out["net_pnl_usdt"] >= 0 else "FAIL"
    elif n_off == 0 and n_on >= 1:
        v["4_net_pnl_positive"] = "EXTEND (چرخه رژیم روشن هنوز کامل نشده)" if out["net_pnl_usdt"] > 0 else "PENDING"
    else:
        v["4_net_pnl_positive"] = "PASS" if out["net_pnl_usdt"] > 0 else "FAIL"
    out["verdict"] = v
    out["overall"] = ("REJECT" if "FAIL" in v.values() or any(str(x).startswith("FAIL") for x in v.values())
                      else "PASS_TO_REAL_1000" if all(x == "PASS" for x in v.values()) else "IN_PROGRESS")
    return out


def main(argv=None) -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--store", help="بدون آن، داده لازم مستقیم از API گرفته می‌شود")
    ap.add_argument("--bot")
    ap.add_argument("--out-dir", default=str(Path(__file__).resolve().parents[1] / "reports"))
    a = ap.parse_args(argv)
    import psycopg

    with psycopg.connect(os.environ["DATABASE_URL"]) as conn:
        r = audit(conn, a.store, a.bot)
    Path(a.out_dir, f"paper_audit_{r['bot'][:8]}.json").write_text(json.dumps(r, ensure_ascii=False, indent=1, default=str))
    print(json.dumps(r, ensure_ascii=False, indent=1, default=str))
    return 0


if __name__ == "__main__":
    sys.exit(main())
