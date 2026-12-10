"""آزمون یکپارچه worker واچ‌لیست با Postgres واقعی و HTTP شبیه‌سازی‌شده.

اجرا فقط وقتی TEST_DATABASE_URL تنظیم شده باشد (دیتابیس خالی با schema/auth/watchlist).
"""
import json
import os
import time

import numpy as np
import pytest

psycopg = pytest.importorskip("psycopg")
httpx = pytest.importorskip("httpx")
DB = os.environ.get("TEST_DATABASE_URL")
pytestmark = pytest.mark.skipif(not DB, reason="TEST_DATABASE_URL not set")


def _klines(price_end: float, n=400):
    now = int(time.time() // 3600 * 3600 * 1000) - 3600_000 * n
    rng = np.random.default_rng(1)
    c = np.linspace(100, price_end, n) * (1 + rng.normal(0, 0.002, n))
    return [[now + i * 3600_000, f"{c[i - 1] if i else c[0]}", f"{c[i] * 1.003}", f"{c[i] * 0.997}", f"{c[i]}", "1",
             now + (i + 1) * 3600_000 - 1, "1000", 1, "0", "500", "0"] for i in range(n)]


RSS = """<rss><channel><item><title>Major crypto exchange hacked, $900 million in bitcoin stolen</title>
<link>https://www.coindesk.com/hack-1</link><pubDate>{d}</pubDate><description>Breaking</description></item></channel></rss>"""


class FakeMarket:
    """جای لایه CCXT: همان خروجی MarketData.ohlcv"""

    def ohlcv(self, symbol, tf, limit=400):
        import pandas as pd

        k = _klines(130.0)
        df = pd.DataFrame({"open": [float(x[1]) for x in k], "high": [float(x[2]) for x in k], "low": [float(x[3]) for x in k],
                           "close": [float(x[4]) for x in k], "volume": 1.0},
                          index=pd.to_datetime([x[0] for x in k], unit="ms", utc=True))
        return df


def handler(req: httpx.Request) -> httpx.Response:
    u = str(req.url)
    if "telegram.org" in u:
        handler.sent.append(json.loads(req.content)["text"])
        return httpx.Response(200, json={"ok": True})
    if "coindesk.com" in u:
        from email.utils import formatdate
        return httpx.Response(200, text=RSS.format(d=formatdate(usegmt=True)))
    return httpx.Response(404)


handler.sent = []


def test_worker_cycle_end_to_end(monkeypatch):
    from engine.watch_worker import run_once

    monkeypatch.setenv("TELEGRAM_BOT_TOKEN", "test")
    monkeypatch.setenv("NEWS_FEEDS", "https://www.coindesk.com/arc/outboundfeeds/rss/")
    with psycopg.connect(DB) as conn:
        with conn.cursor() as cur:
            cur.execute("TRUNCATE users, news_items, indicator_snapshots CASCADE")
            cur.execute("INSERT INTO users (email, password_hash) VALUES ('a@b.c','x') RETURNING id")
            uid = cur.fetchone()[0]
            cur.execute("INSERT INTO telegram_links (user_id, telegram_chat_id, link_token, is_active) VALUES (%s, 42, 't', TRUE)", (uid,))
            cur.execute("INSERT INTO watchlists (user_id, name) VALUES (%s, 'اصلی') RETURNING id", (uid,))
            wl = cur.fetchone()[0]
            cur.execute("INSERT INTO watchlist_items (watchlist_id, symbol) VALUES (%s, 'BTC')", (wl,))
            cur.execute("""INSERT INTO watch_alerts (user_id, symbol, kind, timeframe, params) VALUES
                           (%s,'BTC','PRICE_ABOVE','1h','{"price": 120}'), (%s,'BTC','NEWS_SHOCK','1h','{}'),
                           (%s,'BTC','RSI_BELOW','1h','{"value": 5}')""", (uid, uid, uid))
        conn.commit()
        client = httpx.Client(transport=httpx.MockTransport(handler))
        s1 = run_once(conn, client, FakeMarket())
        assert s1["news"] == 1 and s1["snapshots"] >= 2
        # قیمت بالای ۱۲۰ از همان ابتدا → هشدار قیمت؛ شوک خبری در دور اول فقط ثبت وضعیت می‌شود
        assert any("بالاتر رفت" in m for m in handler.sent)
        with conn.cursor() as cur:
            cur.execute("SELECT states, news FROM indicator_snapshots WHERE symbol='BTC' AND timeframe='1h'")
            states, news = cur.fetchone()
            assert news["shock"] is True and news["score"] < 0
            cur.execute("UPDATE watch_alerts SET last_state = 'calm' WHERE kind = 'NEWS_SHOCK'")
        conn.commit()
        n_before = len(handler.sent)
        s2 = run_once(conn, client, FakeMarket())
        assert s2["news"] == 0                        # همان خبر دوباره ذخیره نمی‌شود
        assert any("خبر مهم" in m for m in handler.sent[n_before:])
        assert not any("بالاتر رفت" in m for m in handler.sent[n_before:])   # عبور نه تکرار
        with conn.cursor() as cur:
            cur.execute("SELECT COUNT(*) FROM watch_alert_events WHERE delivered_telegram")
            assert cur.fetchone()[0] == 2
