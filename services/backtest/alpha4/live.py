"""کار روزانه VT20: تازه کردن کندل روزانه بسته‌شده، تصمیم با همان decide_day بک‌تست، نوشتن در DB.

    # یک بار (برای امروز UTC):
    DATABASE_URL=... python -m alpha4.live --store data/ohlcv-live --once
    # سرویس دائمی: هر روز بعد از ۰۰:۱۰ UTC، با تلاش دوباره تا ۰۶:۰۰ UTC
    DATABASE_URL=... python -m alpha4.live --store data/ohlcv-live --daemon

تصمیم روز D:
  ۱. کندل‌های روزانه تا D−1 (فقط بسته‌شده) برای ۱۰۱ نماد قفل‌شده از Binance spot با CCXT.
  ۲. اگر داده کامل نیست (BTC یا < ۹۰٪ نمادها) → تصمیمی ساخته نمی‌شود (بعداً SKIPPED + هشدار runner).
  ۳. برای هر ربات ACTIVE با strategy_key = VT20 که تصمیم امروز را ندارد: دارایی و نقد از trades_ledger،
     وضعیت از rotation_state، قیمت لحظه (تیکر) به‌جای باز شدن D، و decide_day.
  ۴. در یک تراکنش: rotation_decisions (کلید اصلی ربات+روز → هرگز دو تصمیم)، rotation_orders، rotation_state.
اجرای سفارش‌ها کار runner مشترک (execution-engine) است.
"""
from __future__ import annotations

import argparse
import hashlib
import json
import os
import sys
import time
from dataclasses import fields
from datetime import datetime, timedelta, timezone
from pathlib import Path

import numpy as np
import pandas as pd

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import alpha4  # noqa: E402,F401
from alpha3.data import Market, daily_universe  # noqa: E402
from alpha4.rotation import Precomp, RotConfig, RotState, build_panel, decide_day, update_peaks  # noqa: E402
from pipeline.ohlcv_store import OhlcvStore  # noqa: E402

HERE = Path(__file__).parent
SPEC = HERE / "paper_vt20.json"
STRATEGY_KEY = "VT20"


def log(msg: str) -> None:
    print(f"{datetime.now(timezone.utc):%Y-%m-%d %H:%M:%S}Z {msg}", flush=True)


def load_spec(path: Path = SPEC) -> tuple[dict, str, RotConfig]:
    raw = path.read_bytes()
    spec = json.loads(raw)
    if spec.get("status") != "approved":
        raise SystemExit("paper spec not approved")
    names = {f.name for f in fields(RotConfig)}
    cfg = RotConfig(**{k: v for k, v in spec["strategy"]["config"].items() if k in names})
    return spec, hashlib.sha256(raw).hexdigest(), cfg


def to_ccxt(base: str) -> str:
    return f"{base}/USDT"


# آدرس داده عمومی Binance: data-api.binance.vision فقط داده بازار است و از IPهای آمریکا (GitHub Actions)
# خطای 451 نمی‌دهد؛ همان کندل‌ها و تیکرهای api.binance.com. فقط بازار اسپات بارگذاری می‌شود (بدون fapi/dapi).
BINANCE_PUBLIC_API = os.environ.get("BINANCE_PUBLIC_API", "https://data-api.binance.vision/api/v3")


def make_client():
    import ccxt

    return ccxt.binance({"enableRateLimit": True, "urls": {"api": {"public": BINANCE_PUBLIC_API}},
                         "options": {"defaultType": "spot", "fetchMarkets": {"types": ["spot"]}}})


# ───────────── داده ─────────────

def refresh_store(store: OhlcvStore, symbols: list[str], client, now_ms: int, since: str = "2020-01-01") -> dict:
    from pipeline.download_universe import download_one

    since_ms = int(pd.Timestamp(since, tz="UTC").value // 1_000_000)
    out = {}
    for s in symbols:
        try:
            out[s] = download_one(client, store, s, "1d", since_ms, now_ms, retries=3)
        except Exception as e:  # noqa: BLE001
            out[s] = f"ERR {type(e).__name__}"
    return out


def load_daily(store: OhlcvStore, symbols: list[str], start: str, day: pd.Timestamp, ucfg: dict) -> Market:
    """کندل‌های روزانه تا D−1 + یک ردیف خالی برای D (برای اینکه ردیف تصمیم در پنل باشد)."""
    t0 = pd.Timestamp(start, tz="UTC")
    d1 = {}
    for s in symbols:
        d = store.read(s, "1d")
        d = d[(d.index >= t0) & (d.index < day)]
        if len(d):
            d1[s] = d
    if not d1:
        return Market({}, {}, pd.DataFrame())
    idx = pd.date_range(min(d.index.min() for d in d1.values()), day, freq="1D")
    d1 = {s: d.reindex(idx) for s, d in d1.items()}
    uni = daily_universe(d1, ucfg["top_n"], ucfg["min_volume_usd"], ucfg["min_history_days"])
    uni.attrs["expected_count"] = len(set(symbols))
    return Market(d1, d1, uni)


def data_complete(m: Market, day: pd.Timestamp) -> tuple[bool, str]:
    prev, prev2 = day - pd.Timedelta(days=1), day - pd.Timedelta(days=2)
    btc = m.d1.get("BTC")
    if btc is None or not np.isfinite(btc["close"].get(prev, np.nan)):
        return False, f"BTC candle {prev.date()} missing"
    had = [s for s, d in m.d1.items() if np.isfinite(d["close"].get(prev2, np.nan))]
    got = [s for s in had if np.isfinite(m.d1[s]["close"].get(prev, np.nan))]
    expected = max(1, len(had), m.universe.attrs.get("expected_count", len(m.d1)))
    ratio = len(got) / expected
    return ratio >= 0.9, f"{len(got)}/{expected} symbols have {prev.date()}"


# ───────────── وضعیت ربات از DB ─────────────

def bot_book(cur, sub_id: str, budget: float) -> tuple[float, dict[str, float], dict[str, float]]:
    """نقد و دارایی ربات از دفتر: نقد = بودجه + سود خالص بسته‌ها − بهای تمام‌شده لات‌های باز (با کارمزد ورود)."""
    cur.execute("SELECT COALESCE(SUM(net_pnl_usd),0) FROM trades_ledger WHERE subscription_id=%s AND status<>'OPEN'", (sub_id,))
    realized = float(cur.fetchone()[0])
    cur.execute("SELECT symbol, qty, entry_price, fees_usd FROM trades_ledger WHERE subscription_id=%s AND status='OPEN'", (sub_id,))
    units, cost, entry_val = {}, 0.0, {}
    for sym, qty, px, fee in cur.fetchall():
        base = sym.split("/")[0]
        units[base] = units.get(base, 0.0) + float(qty)
        entry_val[base] = entry_val.get(base, 0.0) + float(qty) * float(px)
        cost += float(qty) * float(px) + float(fee)
    avg_entry = {s: entry_val[s] / units[s] for s in units}
    return budget + realized - cost, units, avg_entry


def load_state(cur, sub_id: str) -> RotState:
    cur.execute("SELECT state FROM rotation_state WHERE subscription_id=%s", (sub_id,))
    r = cur.fetchone()
    if not r:
        return RotState()
    s = r[0]
    return RotState(last_reb=pd.Timestamp(s["last_reb"]) if s.get("last_reb") else None, prev_on=bool(s.get("prev_on")),
                    peak={k: float(v) for k, v in s.get("peak", {}).items()})


def dump_state(st: RotState) -> str:
    return json.dumps({"last_reb": st.last_reb.isoformat() if st.last_reb is not None else None, "prev_on": st.prev_on,
                       "peak": st.peak}, ensure_ascii=False)


# ───────────── تصمیم ─────────────

def decide_for_bots(conn, m: Market, cfg: RotConfig, spec: dict, sha: str, day: pd.Timestamp, prices: dict[str, float],
                    confirm_days: int) -> list[dict]:
    p = build_panel(m, confirm_days)
    prev = day - pd.Timedelta(days=1)
    raw_on = None
    # قیمت لحظه تصمیم = «باز شدن D»؛ نماد بی‌قیمت از تصمیم خرید حذف می‌شود و برای فروش بسته شدن D−1
    for s in p.open.columns:
        p.open.loc[day, s] = prices.get(s, np.nan)
    pc = Precomp(p, cfg)
    o = p.open.loc[day].copy()
    o = o.fillna(p.close.loc[prev])
    from alpha3.regime import regime_daily
    raw_on = bool(regime_daily(m.d1, m.universe, "BTC")["on"].reindex(p.close.index).fillna(False).loc[day])
    out = []
    with conn.cursor() as cur:
        cur.execute("""SELECT id, capital_budget_usdt FROM copy_subscriptions
                        WHERE source_type='AUTO_BOT' AND strategy_key=%s AND status='ACTIVE'""", (STRATEGY_KEY,))
        bots = cur.fetchall()
    for sub_id, budget in bots:
        sub_id = str(sub_id)
        with conn.transaction():
            with conn.cursor() as cur:
                cur.execute("SELECT 1 FROM rotation_decisions WHERE subscription_id=%s AND day_utc=%s", (sub_id, day.date()))
                if cur.fetchone():
                    out.append({"bot": sub_id, "status": "EXISTS"})
                    continue
                cur.execute("SELECT 1 FROM rotation_orders WHERE subscription_id=%s AND status='PENDING' AND day_utc<%s LIMIT 1",
                            (sub_id, day.date()))
                stale_pending = cur.fetchone() is not None
                cash, units, avg_entry = bot_book(cur, sub_id, float(budget))
                st = load_state(cur, sub_id)
                # پایان روز D−1: peak نمادهای در دست با بسته شدن D−1؛ peak نماد فروخته‌شده حذف؛ نماد بی‌peak = قیمت ورود
                for s in list(st.peak):
                    if s not in units:
                        st.peak.pop(s)
                for s in units:
                    st.peak.setdefault(s, avg_entry[s])
                update_peaks(st, units, p.close.loc[prev].fillna(pd.Series(avg_entry)))
                orders, info = decide_day(pc, cfg, day, o, cash, units, st)
                note = {"cash_ref": cash, "units_ref": units, "stale_pending_orders": stale_pending}
                cur.execute(
                    """INSERT INTO rotation_decisions (subscription_id, day_utc, regime_raw, regime_on, regime_changed, rebalance,
                           scale, ex_ante_vol, exposure, equity_ref_usdt, targets, data_last_day, strategy_sha256, note)
                       VALUES (%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s)""",
                    (sub_id, day.date(), raw_on, info["regime_on"], info["regime_changed"], info["rebalance"], info.get("scale"),
                     info.get("ex_ante_vol"), info.get("exposure"),
                     info.get("equity_ref", cash + sum(u * float(o[s]) for s, u in units.items())),
                     json.dumps({k: round(v, 6) for k, v in info.get("targets", {}).items()}, ensure_ascii=False),
                     prev.date(), sha, json.dumps(note, ensure_ascii=False)))
                held = dict(units)
                for i, od in enumerate(orders):
                    s, q = od["sym"], od["qty"]
                    full = q < 0 and abs(abs(q) - held.get(s, 0.0)) <= 1e-9 * max(1.0, held.get(s, 0.0))
                    held[s] = held.get(s, 0.0) + q
                    cur.execute(
                        """INSERT INTO rotation_orders (subscription_id, day_utc, seq, symbol, side, qty, notional_usdt, ref_price,
                               reason, client_order_id) VALUES (%s,%s,%s,%s,%s,%s,%s,%s,%s,%s)""",
                        (sub_id, day.date(), i, to_ccxt(s), "SELL" if q < 0 else "BUY",
                         None if (q > 0 or full) else abs(q), q * od["price"] if q > 0 else None, od["price"], od["reason"],
                         f"vt-{sub_id[:8]}-{day:%y%m%d}-{i}"))
                cur.execute("""INSERT INTO rotation_state (subscription_id, state, updated_at) VALUES (%s,%s,NOW())
                               ON CONFLICT (subscription_id) DO UPDATE SET state=EXCLUDED.state, updated_at=NOW()""",
                            (sub_id, dump_state(st)))
        out.append({"bot": sub_id, "status": "PENDING", "orders": len(orders), "regime_on": info["regime_on"],
                    "rebalance": info["rebalance"], "exposure": info.get("exposure")})
    return out


def write_skipped(conn, sha: str, day: pd.Timestamp, reason: str) -> None:
    with conn.transaction(), conn.cursor() as cur:
        cur.execute("SELECT id FROM copy_subscriptions WHERE source_type='AUTO_BOT' AND strategy_key=%s AND status='ACTIVE'", (STRATEGY_KEY,))
        for (sub_id,) in cur.fetchall():
            cur.execute("""INSERT INTO rotation_decisions (subscription_id, day_utc, status, regime_on, data_last_day, strategy_sha256, note)
                           VALUES (%s,%s,'SKIPPED',FALSE,%s,%s,%s) ON CONFLICT DO NOTHING""",
                        (sub_id, day.date(), (day - pd.Timedelta(days=1)).date(), sha, f"STALE_DATA: {reason}"))


def fetch_prices(client, symbols: list[str]) -> dict[str, float]:
    out = {}
    try:
        tk = client.fetch_tickers([to_ccxt(s) for s in symbols])
        for s in symbols:
            t = tk.get(to_ccxt(s)) or {}
            px = t.get("last") or t.get("close")
            if px:
                out[s] = float(px)
    except Exception as e:  # noqa: BLE001
        log(f"fetch_tickers failed: {type(e).__name__}; per-symbol fallback")
        for s in symbols:
            try:
                out[s] = float(client.fetch_ticker(to_ccxt(s))["last"])
            except Exception:  # noqa: BLE001
                pass
    return out


def run_day(conn, store_root: str | None, day: pd.Timestamp, *, refresh: bool, prices: dict[str, float] | None, client=None,
            spec_path: Path = SPEC, final_attempt: bool = False, fetch_days: int | None = None) -> dict:
    """store_root=None با fetch_days: بدون مخزن ماندگار، فقط fetch_days روز آخر مستقیم از API در پوشه موقت
    (برای GitHub Actions). هم‌ارزی تصمیم با کل تاریخچه برای ۲۲۰ و ۴۰۰ روز روی همه ۸۹۱ روز CONFIRM
    بررسی شد (alpha4.window_check)."""
    spec, sha, cfg = load_spec(spec_path)
    syms = spec["strategy"]["symbols_frozen"]
    start = spec["strategy"]["universe"]["history_start"]
    tmp = None
    if store_root is None:
        import tempfile

        tmp = tempfile.TemporaryDirectory()
        store_root = tmp.name
        refresh = True
        start = str((day - pd.Timedelta(days=fetch_days or 400)).date())
    store = OhlcvStore(store_root, "binance")
    if refresh:
        now_ms = int(day.value // 1_000_000)        # فقط کندل‌هایی که تا ۰۰:۰۰ روز D بسته شده‌اند
        r = refresh_store(store, syms, client, now_ms, since=start)
        errs = {k: v for k, v in r.items() if isinstance(v, str)}
        if errs:
            log(f"refresh errors ({len(errs)}): {dict(list(errs.items())[:5])}")
    m = load_daily(store, syms, start, day, spec["strategy"]["universe"])
    ok, why = data_complete(m, day)
    if not ok:
        if final_attempt:
            write_skipped(conn, sha, day, why)
        return {"day": str(day.date()), "status": "STALE_DATA", "why": why}
    if prices is None:
        prices = fetch_prices(client, syms)
    res = decide_for_bots(conn, m, cfg, spec, sha, day, prices, spec["strategy"]["regime_confirm_days"])
    if tmp is not None:
        tmp.cleanup()
    return {"day": str(day.date()), "status": "OK", "data": why, "sha": sha[:12], "prices": len(prices), "bots": res}


def all_done(conn, day: pd.Timestamp) -> bool:
    """همه ربات‌های فعال VT20 تصمیم امروز را دارند؟ (پیش‌بررسی ارزان برای اجرای ساعتی)"""
    with conn.cursor() as cur:
        cur.execute("""SELECT COUNT(*) FROM copy_subscriptions s WHERE s.source_type='AUTO_BOT' AND s.strategy_key=%s AND s.status='ACTIVE'
                         AND NOT EXISTS (SELECT 1 FROM rotation_decisions d WHERE d.subscription_id=s.id AND d.day_utc=%s)""",
                    (STRATEGY_KEY, day.date()))
        return cur.fetchone()[0] == 0


def dry_run(a) -> int:
    """بدون DB: داده را تازه می‌کند (مگر --no-refresh)، کامل بودن داده و رژیم و سبد هدف امروز را برای سبد خالی چاپ می‌کند."""
    spec, sha, cfg = load_spec(Path(a.spec))
    syms = spec["strategy"]["symbols_frozen"]
    day = pd.Timestamp(a.day, tz="UTC") if a.day else pd.Timestamp.now(tz="UTC").normalize()
    import tempfile

    tmp = None
    if a.store is None:
        tmp = tempfile.TemporaryDirectory()
    store = OhlcvStore(a.store or tmp.name, "binance")
    start = spec["strategy"]["universe"]["history_start"] if a.store else str((day - pd.Timedelta(days=a.fetch_days)).date())
    client = make_client() if (not a.no_refresh or not a.prices_json) else None
    if not a.no_refresh or a.store is None:
        r = refresh_store(store, syms, client, int(day.value // 1_000_000), since=start)
        errs = {k: v for k, v in r.items() if isinstance(v, str)}
        log(f"refresh: {sum(v for v in r.values() if isinstance(v, int))} new candles, errors: {errs or 'none'}")
    m = load_daily(store, syms, start, day, spec["strategy"]["universe"])
    ok, why = data_complete(m, day)
    log(f"data complete={ok}: {why}")
    prices = json.loads(Path(a.prices_json).read_text()) if a.prices_json else fetch_prices(client, syms)
    log(f"prices: {len(prices)}/{len(syms)} symbols")
    p = build_panel(m, spec["strategy"]["regime_confirm_days"])
    for s in p.open.columns:
        p.open.loc[day, s] = prices.get(s, np.nan)
    st = RotState()
    orders, info = decide_day(Precomp(p, cfg), cfg, day, p.open.loc[day].fillna(p.close.loc[day - pd.Timedelta(days=1)]), 1000.0, {}, st)
    print(json.dumps({"day": str(day.date()), "spec_sha256": sha, "data_ok": ok, "regime_on": info["regime_on"],
                      "targets_for_empty_1000usdt": {k: round(v, 4) for k, v in info.get("targets", {}).items()},
                      "exposure": info.get("exposure"), "scale": info.get("scale"), "orders": len(orders)}, ensure_ascii=False, indent=1))
    return 0 if ok else 3


def main(argv=None) -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--store", help="مخزن Parquet ماندگار؛ بدون آن با --fetch-days هر بار مستقیم از API")
    ap.add_argument("--fetch-days", type=int, default=400)
    ap.add_argument("--skip-if-done", action="store_true", help="اگر همه ربات‌ها تصمیم امروز را دارند، بی‌درنگ خارج شو")
    ap.add_argument("--final-attempt", action="store_true", help="اگر داده ناقص است تصمیم SKIPPED ثبت کن (آخرین تلاش روز)")
    ap.add_argument("--once", action="store_true")
    ap.add_argument("--daemon", action="store_true")
    ap.add_argument("--day", help="YYYY-MM-DD (پیش‌فرض: امروز UTC)")
    ap.add_argument("--no-refresh", action="store_true", help="کندل‌ها را از CCXT تازه نکن (بازپخش/تست)")
    ap.add_argument("--prices-json", help="قیمت لحظه تصمیم از فایل {BASE: price} (بازپخش/تست)")
    ap.add_argument("--spec", default=str(SPEC))
    ap.add_argument("--dry-run", action="store_true", help="پیش‌آزمون: تازه کردن داده و نمایش تصمیم برای سبد خالی، بدون DB")
    a = ap.parse_args(argv)
    if a.dry_run:
        return dry_run(a)
    import psycopg

    conn = psycopg.connect(os.environ["DATABASE_URL"], autocommit=True)
    if a.once or a.day:
        day = pd.Timestamp(a.day, tz="UTC") if a.day else pd.Timestamp.now(tz="UTC").normalize()
        if a.skip_if_done and all_done(conn, day):
            log(f"{day.date()}: all VT20 bots already have today's decision")
            return 0
    client = make_client() if (not a.no_refresh or not a.prices_json) else None
    prices = json.loads(Path(a.prices_json).read_text()) if a.prices_json else None
    if a.once or a.day:
        r = run_day(conn, a.store, day, refresh=not a.no_refresh, prices=prices, client=client, spec_path=Path(a.spec),
                    final_attempt=a.final_attempt, fetch_days=a.fetch_days)
        log(json.dumps(r, ensure_ascii=False, default=str))
        return 0 if r["status"] == "OK" else 3
    if a.daemon:
        client = client or make_client()
        log("VT20 daily job started")
        done_day = None
        while True:
            now = pd.Timestamp.now(tz="UTC")
            day = now.normalize()
            if done_day != day and now >= day + pd.Timedelta(minutes=10):
                final = now >= day + pd.Timedelta(hours=6)
                try:
                    r = run_day(conn, a.store, day, refresh=True, prices=None, client=client, spec_path=Path(a.spec), final_attempt=final,
                                fetch_days=a.fetch_days)
                    log(json.dumps(r, ensure_ascii=False, default=str))
                    if r["status"] == "OK" or final:
                        done_day = day
                except Exception as e:  # noqa: BLE001
                    log(f"run_day failed: {type(e).__name__}: {e}")
                    try:
                        conn.close()
                    except Exception:  # noqa: BLE001
                        pass
                    conn = psycopg.connect(os.environ["DATABASE_URL"], autocommit=True)
            time.sleep(600 if done_day != day else 60)
    ap.print_help()
    return 2


if __name__ == "__main__":
    sys.exit(main())
