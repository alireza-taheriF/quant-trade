"""جمع‌آوری زنده خبر از RSS منابع اصلی و (اختیاری) CryptoPanic.

هر دور: خبرهای تازه خوانده، با `news.classify` دسته‌بندی و در جدول news_items ذخیره می‌شوند
(یک بار برای هر URL). همین جدول بعداً آرشیو point-in-time برای بک‌تست لایه خبر است.

منابع با متغیر محیطی NEWS_FEEDS (جداشده با ویرگول) قابل تغییرند. CRYPTOPANIC_TOKEN اگر
تنظیم شود، خبرهای CryptoPanic هم خوانده می‌شود.
"""
from __future__ import annotations

import os
import xml.etree.ElementTree as ET
from datetime import datetime, timezone
from email.utils import parsedate_to_datetime
from urllib.parse import urlparse

import httpx

from .news import NewsItem, ScoredNews, classify

DEFAULT_FEEDS = (
    "https://www.coindesk.com/arc/outboundfeeds/rss/",
    "https://cointelegraph.com/rss",
    "https://decrypt.co/feed",
    "https://www.theblock.co/rss.xml",
    "https://bitcoinmagazine.com/.rss/full/",
    "https://blockworks.co/feed",
    "https://www.federalreserve.gov/feeds/press_all.xml",
    "https://www.sec.gov/news/pressreleases.rss",
)


def _text(el, tag: str) -> str:
    x = el.find(tag)
    return (x.text or "").strip() if x is not None and x.text else ""


def _parse_time(s: str) -> datetime | None:
    if not s:
        return None
    try:
        d = parsedate_to_datetime(s)
    except (TypeError, ValueError):
        try:
            d = datetime.fromisoformat(s.replace("Z", "+00:00"))
        except ValueError:
            return None
    return d if d.tzinfo else d.replace(tzinfo=timezone.utc)


def parse_rss(xml: str, fallback_source: str = "") -> list[NewsItem]:
    root = ET.fromstring(xml)
    items = []
    atom = "{http://www.w3.org/2005/Atom}"
    for it in root.iter("item"):
        link = _text(it, "link")
        t = _parse_time(_text(it, "pubDate")) or datetime.now(timezone.utc)
        items.append(NewsItem(t.astimezone(timezone.utc), _text(it, "title"), _text(it, "description")[:500],
                              urlparse(link).netloc or fallback_source, link))
    for it in root.iter(f"{atom}entry"):
        ln = it.find(f"{atom}link")
        link = ln.get("href", "") if ln is not None else ""
        t = _parse_time(_text(it, f"{atom}updated") or _text(it, f"{atom}published")) or datetime.now(timezone.utc)
        items.append(NewsItem(t.astimezone(timezone.utc), _text(it, f"{atom}title"), _text(it, f"{atom}summary")[:500],
                              urlparse(link).netloc or fallback_source, link))
    return items


def fetch_all(client: httpx.Client) -> list[NewsItem]:
    feeds = [f.strip() for f in os.environ.get("NEWS_FEEDS", ",".join(DEFAULT_FEEDS)).split(",") if f.strip()]
    out: list[NewsItem] = []
    for url in feeds:
        try:
            r = client.get(url, timeout=10, headers={"user-agent": "quant-trade-news/1.0"})
            r.raise_for_status()
            out.extend(parse_rss(r.text, urlparse(url).netloc))
        except (httpx.HTTPError, ET.ParseError):
            continue
    token = os.environ.get("CRYPTOPANIC_TOKEN")
    if token:
        try:
            r = client.get("https://cryptopanic.com/api/developer/v2/posts/", params={"auth_token": token, "kind": "news"}, timeout=10)
            for p in r.json().get("results", []):
                t = _parse_time(p.get("published_at", "")) or datetime.now(timezone.utc)
                src = (p.get("source") or {}).get("domain", "cryptopanic.com")
                out.append(NewsItem(t, p.get("title", ""), p.get("description", "") or "", src, p.get("url") or p.get("slug", "")))
        except (httpx.HTTPError, ValueError):
            pass
    # خبری با زمان آینده (ساعت اشتباه منبع) به زمان دیده‌شدن محدود می‌شود
    now = datetime.now(timezone.utc)
    for n in out:
        if n.time > now:
            n.time = now
    return [n for n in out if n.title and n.url]


def store(conn, items: list[NewsItem]) -> list[ScoredNews]:
    """خبرهای جدید را ذخیره و دسته‌بندی‌شده‌هایشان را برمی‌گرداند."""
    fresh: list[ScoredNews] = []
    with conn.cursor() as cur:
        for n in items:
            s = classify(n)
            cur.execute(
                """INSERT INTO news_items (url, source, title, summary, published_at, event, direction, severity, confidence, coins)
                   VALUES (%s,%s,%s,%s,%s,%s,%s,%s,%s,%s) ON CONFLICT (url) DO NOTHING RETURNING id""",
                (n.url, n.source[:120], n.title, n.summary, n.time, s.event if s else None, s.direction if s else None,
                 s.severity if s else None, s.confidence if s else None,
                 __import__("json").dumps(s.coins if s else {})),
            )
            if cur.fetchone() and s:
                fresh.append(s)
    conn.commit()
    return fresh


def load_recent(conn, hours: int = 72) -> list[ScoredNews]:
    with conn.cursor() as cur:
        cur.execute(
            """SELECT GREATEST(published_at,seen_at), title, summary, source, url, event, direction, severity, confidence, coins
                 FROM news_items WHERE event IS NOT NULL AND GREATEST(published_at,seen_at) <= NOW() AND published_at > NOW() - make_interval(hours => %s)""",
            (hours,),
        )
        rows = cur.fetchall()
    return [ScoredNews(NewsItem(r[0], r[1], r[2], r[3], r[4]), r[5], int(r[6]), float(r[7]), float(r[8]), dict(r[9]))
            for r in rows]
