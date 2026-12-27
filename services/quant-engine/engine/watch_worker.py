"""Worker واچ‌لیست: رصد مداوم کوین‌های واچ‌لیست همه کاربران، هشدار و خبر.

    DATABASE_URL=postgres://... TELEGRAM_BOT_TOKEN=... python -m engine.watch_worker

هر دور (پیش‌فرض ۶۰ ثانیه):
1. خبرهای تازه از RSS خوانده، دسته‌بندی و در news_items ذخیره می‌شوند.
2. برای هر کوینی که دست‌کم در یک واچ‌لیست یا هشدار فعال است، کندل‌های بسته‌شده
   تایم‌فریم‌های لازم گرفته و وضعیت اندیکاتورها + فشار خبری در indicator_snapshots نوشته می‌شود.
3. هر هشدار فعال بررسی می‌شود. هشدار فقط روی «عبور» (تغییر وضعیت نسبت به دور قبل) و
   بعد از گذشت cooldown فرستاده می‌شود، نه در هر دور که شرط برقرار است.
4. پیام به تلگرام کاربر (اگر وصل باشد) و به جدول watch_alert_events می‌رود.

منبع کندل: لایه CCXT (pipeline.market_data) با ترتیب صرافی‌های DATA_EXCHANGES (پیش‌فرض binance,bingx).
"""
from __future__ import annotations

import json
import logging
import os
import time
from datetime import datetime, timedelta, timezone

import httpx
import pandas as pd

from . import indicators as I
from .news import aggregate
from .news_feed import fetch_all, load_recent, store

log = logging.getLogger("watch_worker")

DEFAULT_TFS = ("15m", "1h")


def _market_data():
    """لایه داده CCXT (services/data-pipeline/pipeline/market_data.py)."""
    import sys
    from pathlib import Path

    sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "data-pipeline"))
    from pipeline.market_data import MarketData

    return MarketData.from_env()


def fetch_candles(market, symbol: str, tf: str, limit: int = 400) -> pd.DataFrame | None:
    """کندل‌های بسته‌شده از هر صرافی پیکربندی‌شده (DATA_EXCHANGES) با CCXT؛ None اگر هیچ‌کدام نداد."""
    try:
        df = market.ohlcv(symbol, tf, limit=limit)
    except Exception:  # noqa: BLE001 — DataUnavailable یا خطای شبکه
        return None
    return df if len(df) >= 60 else None


def alert_state(kind: str, params: dict, snap: dict, prev: dict | None, news_state) -> str:
    """وضعیت فعلی شرط هشدار به‌صورت برچسب. هشدار وقتی می‌رود که برچسب «فعال» تازه ظاهر شود."""
    v, s, price = snap["values"], snap["states"], snap["price"]
    if kind == "PRICE_ABOVE":
        return "on" if price >= params["price"] else "off"
    if kind == "PRICE_BELOW":
        return "on" if price <= params["price"] else "off"
    if kind == "RSI_ABOVE":
        return "on" if (v.get("rsi_14") or 0) >= params["value"] else "off"
    if kind == "RSI_BELOW":
        return "on" if (v.get("rsi_14") or 100) <= params["value"] else "off"
    if kind == "BB_BREAK":
        return s["bollinger"]                    # inside → above_upper / below_lower
    if kind == "ICHIMOKU_CROSS":
        return s["ichimoku"]
    if kind == "MACD_CROSS":
        return s["macd"]
    if kind == "SMA_CROSS":
        f, sl = v.get(f"sma_{params.get('fast', 50)}"), v.get(f"sma_{params.get('slow', 200)}")
        return ("golden" if f > sl else "death") if f and sl else "warming_up"
    if kind == "SIGNAL":
        f = snap.get("forecast")
        if not f:
            return "warming_up"
        return "watch" if f["4"]["up"] >= .52 and f["above200"] else "off"
    if kind == "NEWS_SHOCK":
        return f"shock{news_state.shock_direction}" if news_state and news_state.shock else "calm"
    return "off"


QUIET = {"off", "inside", "in_cloud", "calm", "warming_up"}

MESSAGES = {
    "SIGNAL": lambda sym, st, p, prm, n: f"پیش‌بینی آزمایشی {sym} در چهار ساعت آینده، بدون اجرای سفارش",
    "PRICE_ABOVE": lambda sym, st, p, prm, n: f"🔔 {sym} از {prm['price']:,} بالاتر رفت — قیمت {p:,.6g}",
    "PRICE_BELOW": lambda sym, st, p, prm, n: f"🔔 {sym} از {prm['price']:,} پایین‌تر رفت — قیمت {p:,.6g}",
    "RSI_ABOVE": lambda sym, st, p, prm, n: f"📈 RSI {sym} از {prm['value']} بالاتر رفت — قیمت {p:,.6g}",
    "RSI_BELOW": lambda sym, st, p, prm, n: f"📉 RSI {sym} از {prm['value']} پایین‌تر رفت — قیمت {p:,.6g}",
    "BB_BREAK": lambda sym, st, p, prm, n: f"⚡️ {sym} باند {'بالای' if st == 'above_upper' else 'پایین'} بولینگر را شکست — {p:,.6g}",
    "ICHIMOKU_CROSS": lambda sym, st, p, prm, n: f"☁️ {sym} {'بالای ابر' if st == 'above_cloud' else 'زیر ابر'} ایچیموکو رفت — {p:,.6g}",
    "MACD_CROSS": lambda sym, st, p, prm, n: f"〽️ MACD {sym} {'صعودی' if st == 'bullish' else 'نزولی'} شد — {p:,.6g}",
    "SMA_CROSS": lambda sym, st, p, prm, n: f"✝️ {'گلدن کراس' if st == 'golden' else 'دث کراس'} SMA در {sym} — {p:,.6g}",
    "NEWS_SHOCK": lambda sym, st, p, prm, n: "📰 خبر مهم برای " + sym + ": " + (n.top_events[0]["label"] + " — " + n.top_events[0]["title"][:140] if n and n.top_events else ""),
}


def send_telegram(client: httpx.Client, chat_id: int | str, text: str) -> bool:
    token = os.environ.get("TELEGRAM_BOT_TOKEN")
    if not token or not chat_id:
        return False
    try:
        r = client.post(f"https://api.telegram.org/bot{token}/sendMessage", json={"chat_id": chat_id, "text": text}, timeout=8)
        return r.status_code == 200
    except httpx.HTTPError:
        return False


def run_once(conn, client: httpx.Client, market=None) -> dict:
    """client: فقط برای RSS و تلگرام؛ داده بازار از market (CCXT)."""
    market = market or _market_data()
    stats = {"news": 0, "snapshots": 0, "alerts_fired": 0}
    try:
        stats["news"] = len(store(conn, fetch_all(client)))
    except Exception:  # noqa: BLE001 — خبر نباید رصد قیمت را متوقف کند
        conn.rollback()
        log.exception("news ingestion failed")
    now = datetime.now(timezone.utc)
    news_state = aggregate(load_recent(conn), now)

    with conn.cursor() as cur:
        cur.execute("""SELECT DISTINCT symbol FROM watchlist_items
                       UNION SELECT DISTINCT symbol FROM watch_alerts WHERE is_active""")
        symbols = [r[0] for r in cur.fetchall()]
        cur.execute("""SELECT a.id, a.user_id, a.symbol, a.kind, a.timeframe, a.params, a.cooldown_min, a.last_state,
                              a.last_fired_at, t.telegram_chat_id
                         FROM watch_alerts a LEFT JOIN telegram_links t ON t.user_id = a.user_id AND t.is_active
                        WHERE a.is_active""")
        alerts = cur.fetchall()
        forecasts = {}
        if os.getenv("WATCH_FORECAST") == "1":
            cur.execute("""SELECT symbol,payload FROM research_forecasts
                WHERE model='rolling-v1' AND asof=date_trunc('hour', now(), 'UTC')""")
            forecasts = dict(cur.fetchall())
    need = {(s, tf) for s in symbols for tf in DEFAULT_TFS} | {
        (a[2], "1h" if a[3] == "SIGNAL" else a[4]) for a in alerts
    }
    snaps: dict[tuple[str, str], dict] = {}
    for sym, tf in sorted(need):
        df = fetch_candles(market, sym, tf)
        if df is None:
            continue
        snap = I.snapshot(df)
        ns = news_state.get(sym)
        if tf=="1h" and sym in forecasts:
            snap["forecast"] = forecasts[sym]
            snap["states"]["forecast"] = forecasts[sym]
        snaps[(sym, tf)] = snap
        with conn.cursor() as cur:
            cur.execute(
                """INSERT INTO indicator_snapshots (symbol, timeframe, bar_time, price, states, vals, news, updated_at)
                   VALUES (%s,%s,%s,%s,%s,%s,%s,NOW())
                   ON CONFLICT (symbol, timeframe) DO UPDATE SET bar_time = EXCLUDED.bar_time, price = EXCLUDED.price,
                     states = EXCLUDED.states, vals = EXCLUDED.vals, news = EXCLUDED.news, updated_at = NOW()""",
                (sym, tf, snap["time"], snap["price"], json.dumps(snap["states"]), json.dumps(snap["values"]),
                 json.dumps({"score": ns.score, "trade_score": ns.trade_score, "shock": ns.shock, "top": ns.top_events} if ns else {})),
            )
        stats["snapshots"] += 1
    conn.commit()

    for (aid, uid, sym, kind, tf, params, cooldown, last_state, last_fired, chat) in alerts:
        snap = snaps.get((sym, tf)) or snaps.get((sym, "1h"))
        if kind == "SIGNAL":
            snap = snaps.get((sym, "1h"))
        if snap is None:
            continue
        ns = news_state.get(sym)
        state = alert_state(kind, params or {}, snap, None, ns)
        if kind=="SIGNAL" and state=="warming_up":
            continue
        fire = (state != last_state and state not in QUIET and last_state is not None
                and (last_fired is None or now - last_fired >= timedelta(minutes=cooldown)))
        # اولین دور فقط وضعیت را ثبت می‌کند، مگر شرط قیمتی از همان ابتدا برقرار باشد
        if last_state is None and kind.startswith("PRICE") and state == "on":
            fire = True
        with conn.cursor() as cur:
            cur.execute("UPDATE watch_alerts SET last_state = %s WHERE id = %s", (state, aid))
            if fire:
                msg = MESSAGES.get(kind, lambda *a: f"🔔 {sym}")(sym, state, snap["price"], params or {}, ns)
                if kind=="SIGNAL":
                    fc=snap["forecast"]["4"]
                    msg += f" | احتمال رشد {fc['up']:.1%} | میانه {fc['median']:.6g} | بازه ۸۰٪ {fc['low']:.6g} تا {fc['high']:.6g}"
                ok = send_telegram(client, chat, msg) if chat else False
                cur.execute("""INSERT INTO watch_alert_events (alert_id, user_id, symbol, message, price, delivered_telegram)
                               VALUES (%s,%s,%s,%s,%s,%s)""", (aid, uid, sym, msg, snap["price"], ok))
                cur.execute("UPDATE watch_alerts SET last_fired_at = NOW() WHERE id = %s", (aid,))
                stats["alerts_fired"] += 1
    conn.commit()
    return stats


def main() -> None:
    import psycopg

    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(message)s")
    interval = int(os.environ.get("WATCH_INTERVAL_S", "60"))
    market = _market_data()
    with psycopg.connect(os.environ["DATABASE_URL"]) as conn, httpx.Client() as client:
        while True:
            t = time.time()
            try:
                log.info("cycle %s", run_once(conn, client, market))
            except Exception:  # noqa: BLE001
                conn.rollback()
                log.exception("cycle failed")
            time.sleep(max(5, interval - (time.time() - t)))


if __name__ == "__main__":
    main()
