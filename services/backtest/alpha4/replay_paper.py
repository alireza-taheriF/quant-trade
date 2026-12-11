"""آزمون هم‌خوانی شبیه‌ساز و runner: بازپخش روزبه‌روز داده تاریخی از مسیر واقعی Paper Trading.

    DATABASE_URL=postgresql://postgres@localhost:5433/qt \\
      python -m alpha4.replay_paper --store ../data-pipeline/data/ohlcv --start 2024-09-01 --end 2025-03-01

هر روز D:
  ۱. alpha4.live.run_day با داده تا D−1 و «قیمت لحظه تصمیم» = باز شدن D (همان کد کار روزانه زنده).
  ۲. runner مشترک TS با PaperExchange در ۰۰:۲۰ (قیمت‌ها = باز شدن D) → اجرای سفارش‌ها، دفتر، ریسک.
  ۳. تیک دوم در ۲۳:۵۰ با بسته شدن D → Equity روزانه.
در پایان: شبیه‌ساز بک‌تست (simulate با سرمایه = بودجه) روی همان بازه و مقایسه روزبه‌روز نمادهای
در دست و Equity پایان روز. دیتابیس باید دیتابیس آزمون باشد (users را TRUNCATE می‌کند).
"""
from __future__ import annotations

import argparse
import json
import os
import subprocess
import sys
from dataclasses import replace
from pathlib import Path

import numpy as np
import pandas as pd

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import alpha4  # noqa: E402,F401
from alpha3.data import Market, daily_universe  # noqa: E402
from alpha4 import live  # noqa: E402
from alpha4.rotation import build_panel, simulate  # noqa: E402
from pipeline.ohlcv_store import OhlcvStore  # noqa: E402

EE = Path(__file__).resolve().parents[2] / "execution-engine"


def main(argv=None) -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--store", required=True)
    ap.add_argument("--start", required=True)
    ap.add_argument("--end", required=True)
    ap.add_argument("--out", default=str(Path(__file__).resolve().parents[1] / "reports" / "replay_paper.json"))
    a = ap.parse_args(argv)
    import psycopg

    url = os.environ["DATABASE_URL"]
    if "5433" not in url and "test" not in url:
        raise SystemExit("refusing: replay truncates users; use the test database")
    conn = psycopg.connect(url, autocommit=True)
    with conn.cursor() as cur:
        cur.execute("TRUNCATE users, bot_signals CASCADE")
        cur.execute("INSERT INTO users (email, password_hash) VALUES ('replay@vt20','x') RETURNING id")
        user = cur.fetchone()[0]
        cur.execute("""INSERT INTO copy_subscriptions (follower_id, source_type, capital_budget_usdt, exec_mode, market_type, strategy_key, max_leverage)
                       VALUES (%s,'AUTO_BOT',1000,'PAPER','SPOT','VT20',1) RETURNING id""", (user,))
        bot = str(cur.fetchone()[0])

    spec, sha, cfg = live.load_spec()
    syms = spec["strategy"]["symbols_frozen"]
    store = OhlcvStore(a.store, "binance")
    full = {s: store.read(s, "1d") for s in syms}
    days = pd.date_range(a.start, a.end, freq="1D", tz="UTC", inclusive="left")
    ts = subprocess.Popen(["npx", "tsx", "scripts/replay_ticks.ts"], cwd=EE, stdin=subprocess.PIPE, stdout=subprocess.PIPE,
                          text=True, env={**os.environ})

    def tick(now: pd.Timestamp, prices: dict) -> dict:
        ts.stdin.write(json.dumps({"now": now.isoformat(), "prices": prices}) + "\n")
        ts.stdin.flush()
        return json.loads(ts.stdout.readline())

    rows, events = [], []
    for d in days:
        opens = {s: float(df.loc[d, "open"]) for s, df in full.items() if d in df.index and np.isfinite(df.loc[d, "open"])}
        closes = {s: float(df.loc[d, "close"]) for s, df in full.items() if d in df.index and np.isfinite(df.loc[d, "close"])}
        r = live.run_day(conn, a.store, d, refresh=False, prices=opens)
        t1 = tick(d + pd.Timedelta(minutes=20), opens)
        t2 = tick(d + pd.Timedelta(hours=23, minutes=50), closes)
        with conn.cursor() as cur:
            cur.execute("SELECT state FROM paper_accounts WHERE subscription_id=%s", (bot,))
            st = cur.fetchone()[0]
            cur.execute("SELECT status FROM rotation_decisions WHERE subscription_id=%s AND day_utc=%s", (bot, d.date()))
            dst = cur.fetchone()
            cur.execute("SELECT COUNT(*) FROM rotation_orders WHERE subscription_id=%s AND day_utc=%s AND status<>'FILLED'", (bot, d.date()))
            not_filled = cur.fetchone()[0]
        hold = {k.split("/")[0]: v["qty"] for k, v in st["holdings"].items()}
        eq = st["cashUsdt"] + sum(q * closes[s] for s, q in hold.items())
        rows.append({"day": d, "equity_runner": eq, "held_runner": sorted(hold), "decision": dst[0] if dst else None,
                     "not_filled": not_filled, "actions": [x["res"][0]["action"] if x["res"] else None for x in (t1, t2)]})
        events += [m for x in (t1, t2) for m in x["msgs"]]
        if any(x["res"] and x["res"][0]["action"] in ("KILL", "ERROR") for x in (t1, t2)):
            print("STOP", d.date(), t1, t2)
            break
        if len(rows) % 20 == 0:
            print(d.date(), f"eq={eq:.2f}", flush=True)
    ts.stdin.close()
    ts.wait(timeout=30)

    # شبیه‌ساز بک‌تست روی همان بازه، سرمایه = بودجه، با نگه داشتن دفتر نمادها
    from alpha3.data import load_market
    m = load_market(a.store, "binance", start=spec["strategy"]["universe"]["history_start"])
    p = build_panel(m, spec["strategy"]["regime_confirm_days"])
    sim = simulate(p, replace(cfg, initial=1000.0), a.start, a.end)
    eq_sim = sim["equity"]
    held_sim = {}
    tr = sim["trades"]
    for d in days:
        if len(tr):
            on = tr[(pd.to_datetime(tr.entry_time) <= d) & (pd.to_datetime(tr.exit_time) > d)]
            held_sim[d] = sorted(on.sym)
    out = pd.DataFrame(rows).set_index("day")
    n = len(out)
    out["equity_sim"] = eq_sim.reindex(out.index).to_numpy()
    out = out.iloc[:-1] if len(out) == len(days) else out          # آخرین روز شبیه‌ساز بسته شدن اجباری دارد
    out["held_sim"] = [held_sim.get(d, []) for d in out.index]
    out["rel_diff"] = out.equity_runner / out.equity_sim - 1
    same_hold = (out.held_runner.map(tuple) == out.held_sim.map(tuple))
    rep = {"days": n, "start": a.start, "end": a.end, "max_abs_rel_equity_diff": float(out.rel_diff.abs().max()),
           "final_equity_runner": float(out.equity_runner.iloc[-1]), "final_equity_sim": float(out.equity_sim.iloc[-1]),
           "days_same_holdings": int(same_hold.sum()), "days_compared": int(len(out)),
           "first_holding_mismatch": str(out.index[~same_hold][0].date()) if (~same_hold).any() else None,
           "decisions_not_done": int((out.decision != "DONE").sum()), "orders_not_filled": int(out.not_filled.sum()),
           "actions": pd.Series([x for r in rows for x in r["actions"]]).value_counts().to_dict(),
           "telegram_messages": len(events), "sample_messages": events[:6]}
    Path(a.out).write_text(json.dumps(rep, ensure_ascii=False, indent=1, default=str))
    out.to_csv(Path(a.out).with_suffix(".csv"))
    print(json.dumps({k: v for k, v in rep.items() if k != "sample_messages"}, ensure_ascii=False, default=str))
    return 0 if rep["max_abs_rel_equity_diff"] < 0.01 and rep["days_same_holdings"] == rep["days_compared"] else 1


if __name__ == "__main__":
    sys.exit(main())
