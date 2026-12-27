"""Public, observation-only SQLite recorder. Never issues orders or sends alerts."""

import sqlite3, json, sys, time, hashlib
from datetime import datetime, timezone
from concurrent.futures import ThreadPoolExecutor
from urllib.parse import urlparse
import requests
from engine.news_feed import parse_rss, DEFAULT_FEEDS
from engine.news import classify


def now():
    return datetime.now(timezone.utc)


def stamp(dt):
    return dt.astimezone(timezone.utc).isoformat(timespec="microseconds")


def connect(file):
    db = sqlite3.connect(file, timeout=10)
    db.executescript("""
    CREATE TABLE IF NOT EXISTS observations(
      kind TEXT,source TEXT,identity TEXT,seen_at TEXT NOT NULL,available_at TEXT NOT NULL,
      payload TEXT NOT NULL, PRIMARY KEY(kind,source,identity));
    CREATE INDEX IF NOT EXISTS by_time ON observations(available_at,kind);
    CREATE TABLE IF NOT EXISTS fetch_log(at TEXT, source TEXT, ok INTEGER, detail TEXT);
    """)
    return db


def records(kind, source, obj, seen):
    if kind == "news":
        for a in parse_rss(obj, urlparse(source).netloc):
            if not a.title or not a.url:
                continue
            key = hashlib.sha256(
                (a.url + "\n" + a.title + "\n" + a.summary).encode()
            ).hexdigest()
            scored = classify(a)
            yield (
                kind,
                source,
                key,
                stamp(seen),
                stamp(max(a.time, seen)),
                json.dumps(
                    dict(
                        url=a.url,
                        title=a.title,
                        summary=a.summary,
                        published=stamp(a.time),
                        event=scored.event if scored else None,
                    ),
                    ensure_ascii=False,
                ),
            )
    elif kind == "flow":
        for row in obj:
            end = datetime.fromtimestamp((int(row[6]) + 1) / 1000, tz=timezone.utc)
            if end > seen:
                continue
            q, b = float(row[7]), float(row[10])
            if not 0 <= b <= q or q <= 0:
                continue
            yield (
                kind,
                source,
                stamp(end),
                stamp(seen),
                stamp(seen),
                json.dumps(
                    dict(
                        close_time=stamp(end),
                        buy_quote=b,
                        sell_quote=q - b,
                        trades=int(row[8]),
                        price=float(row[4]),
                        imbalance=2 * b / q - 1,
                    )
                ),
            )
    else:
        bids, asks = obj["bids"], obj["asks"]
        best_bid = float(bids[0][0])
        best_ask = float(asks[0][0])
        if not 0 < best_bid < best_ask:
            raise ValueError("invalid spread")

        def total(rows):
            return sum(float(p) * float(q) for p, q in rows[:20])

        bid, ask = total(bids), total(asks)
        yield (
            kind,
            source,
            str(obj["lastUpdateId"]),
            stamp(seen),
            stamp(seen),
            json.dumps(
                dict(
                    bids=bids[:20],
                    asks=asks[:20],
                    imbalance=(bid - ask) / (bid + ask),
                    spread_bps=(best_ask - best_bid) * 20000 / (best_bid + best_ask),
                )
            ),
        )


def fetch(job):
    kind, source = job
    try:
        if kind == "news":
            res = requests.get(
                source, timeout=12, headers={"User-Agent": "quant-trade-news/1.0"}
            )
        else:
            endpoint = "klines" if kind == "flow" else "depth"
            params = dict(symbol=source + "USDT", limit=20)
            if kind == "flow":
                params.update(interval="1h", limit=3)
            res = requests.get(
                "https://data-api.binance.vision/api/v3/" + endpoint,
                params=params,
                timeout=12,
            )
        res.raise_for_status()
        seen = now()
        data = res.content if kind == "news" else res.json()
        rows = list(records(kind, source, data, seen))
        return rows, (stamp(seen), kind + "/" + source, int(bool(rows)), str(len(rows)))
    except Exception as e:
        return [], (stamp(now()), kind + "/" + source, 0, type(e).__name__)


def cycle(db):
    jobs = [(k, s) for s in ("BTC", "ETH", "SOL") for k in ("depth", "flow")] + [
        ("news", s) for s in DEFAULT_FEEDS
    ]
    with ThreadPoolExecutor(5) as pool:
        for rows, log in pool.map(fetch, jobs):
            with db:
                db.executemany(
                    "INSERT OR IGNORE INTO observations VALUES(?,?,?,?,?,?)", rows
                )
                db.execute("INSERT INTO fetch_log VALUES(?,?,?,?)", log)
    print(
        db.execute("SELECT kind,count(*) FROM observations GROUP BY kind").fetchall(),
        flush=True,
    )


if __name__ == "__main__":
    db = connect(sys.argv[1])
    while True:
        cycle(db)
        if "--loop" not in sys.argv:
            break
        time.sleep(60)
