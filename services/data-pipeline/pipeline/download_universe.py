"""دانلود مستقل و قابل ادامه کندل‌های ۴ ساعته و روزانه یونیورس با CCXT → Parquet.

روی سیستمی اجرا شود که به صرافی دسترسی دارد. نمونه:

    cd services/data-pipeline
    pip install -r requirements.txt
    python -m pipeline.download_universe --exchange binance --since 2020-01-01 --out data/ohlcv

    # فقط نمادهای مشخص:
    python -m pipeline.download_universe --exchange binance --symbols BTC,ETH,SOL --out data/ohlcv
    # فهرست از فایل (یک نماد در هر خط):
    python -m pipeline.download_universe --symbols-file my_universe.txt --out data/ohlcv

انتخاب یونیورس (اگر --symbols یا --symbols-file داده نشود):
    ۲۵۰ ارز اول مارکت‌کپ CoinGecko − استیبل‌کوین‌ها، رپ/استیک‌شده‌ها و طلای توکنیزه (همان دسته‌ها و
    فهرست ثابت universe_filter) − ارزهایی که روی این صرافی جفت USDT ندارند → حداکثر --top نماد.
    فیلترهای نقدشوندگی (حجم، اسپرد، عمق) اینجا اعمال نمی‌شوند؛ آن‌ها در خود پایپ‌لاین و به‌صورت
    point-in-time اعمال می‌شوند. --top پیش‌فرض ۱۵۰ است تا بعد از آن فیلترها حدود ۱۰۰ بماند.

ادامه‌پذیری:
    هر صفحه (حداکثر ۱۰۰۰ کندل) جدا و اتمیک ذخیره می‌شود. اجرای دوباره از آخرین کندل هر فایل ادامه
    می‌دهد. خطای شبکه با backoff نمایی تا --retries بار تکرار می‌شود. نمادی که روی صرافی نیست در
    manifest.json با دلیل ثبت می‌شود. خروج با Ctrl-C هم داده ناقص خراب‌شده باقی نمی‌گذارد.

محدودیت سوگیری بقا:
    CCXT فقط بازارهای فعلی صرافی را می‌دهد. کوینی که قبلاً لیست بود و حذف شد قابل دانلود نیست.
    برای بک‌تست بدون سوگیری بقا، فهرست نمادهای قدیمی (مثلاً LEGACY در pipeline/universe.py) را
    با --symbols اضافه کنید؛ آن‌هایی که هنوز روی صرافی‌اند دانلود می‌شوند و بقیه در manifest ثبت می‌شوند.

خروجی: <out>/<exchange>/<tf>/<BASE>.parquet و <out>/<exchange>/manifest.json (قالب OhlcvStore).
برای تحویل: کل پوشه <out>/<exchange> را zip کنید.
"""
from __future__ import annotations

import argparse
import sys
import time
from datetime import datetime, timezone
from typing import Callable

import pandas as pd

from .ohlcv_store import COLUMNS, OhlcvStore

TF_MS = {"1h": 3_600_000, "4h": 14_400_000, "1d": 86_400_000}


def log(msg: str) -> None:
    print(f"{datetime.now(timezone.utc):%H:%M:%S} {msg}", flush=True)


def select_universe(exchange_client, top: int, cg=None, denylist: dict | None = None) -> list[str]:
    """CoinGecko top 250 − استیبل/رپ/طلا − نبود جفت USDT روی صرافی → حداکثر top نماد (به ترتیب مارکت‌کپ)."""
    from .universe_filter import CoinGecko, UniverseConfig, load_denylist

    cg = cg or CoinGecko()
    deny = load_denylist() if denylist is None else denylist
    cfg = UniverseConfig()
    excluded: set[str] = set(deny)
    ids = cg.category_ids()
    for name in cfg.excluded_categories:
        if name in ids:
            excluded |= {str(c.get("symbol", "")).upper() for c in cg.markets(per_page=250, category=ids[name])}
    markets = exchange_client.load_markets()
    out: list[str] = []
    for c in cg.markets(per_page=250):
        s = str(c["symbol"]).upper()
        if s in excluded or s in out:
            continue
        m = markets.get(f"{s}/USDT")
        if m is None or m.get("active") is False:
            continue
        out.append(s)
        if len(out) >= top:
            break
    return out


def download_one(client, store: OhlcvStore, base: str, tf: str, since_ms: int, now_ms: int,
                 retries: int = 5, sleep: Callable[[float], None] = time.sleep, page_limit: int = 1000) -> int:
    """یک نماد/تایم‌فریم را از آخرین کندل ذخیره‌شده (یا since_ms) تا اکنون کامل می‌کند. خروجی: کندل‌های جدید."""
    symbol = f"{base}/USDT"
    step = TF_MS[tf]
    last = store.last_open_ms(base, tf)
    cursor = max(since_ms, last + step) if last is not None else since_ms
    added = 0
    while cursor + step <= now_ms:
        for attempt in range(retries + 1):
            try:
                rows = client.fetch_ohlcv(symbol, tf, since=cursor, limit=page_limit)
                break
            except Exception as e:  # noqa: BLE001 — خطای شبکه یا محدودیت نرخ
                name = type(e).__name__
                if name in ("BadSymbol", "BadRequest") or attempt == retries:
                    raise
                wait = min(60.0, 2.0 ** attempt)
                log(f"  {symbol} {tf}: {name}, retry {attempt + 1}/{retries} in {wait:.0f}s")
                sleep(wait)
        rows = [r for r in rows if r[0] >= cursor and r[0] + step <= now_ms]  # فقط کندل بسته‌شده
        if not rows:
            # شاید صرافی برای این بازه داده ندارد (قبل از لیست شدن): یک صفحه جلو برو
            if last is None and added == 0 and cursor < now_ms - step:
                nxt = cursor + step * page_limit
                if nxt >= now_ms:
                    break
                cursor = nxt
                continue
            break
        df = pd.DataFrame(rows, columns=["t", "open", "high", "low", "close", "volume"][: len(rows[0])])
        df.index = pd.to_datetime(df.pop("t"), unit="ms", utc=True)
        df["quote_volume"] = df["volume"] * df["close"]
        store.append(base, tf, df[COLUMNS])
        added += len(df)
        cursor = rows[-1][0] + step
    return added


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(description="Resumable CCXT → Parquet downloader (4h + 1d) for the universe")
    ap.add_argument("--exchange", default="binance", help="CCXT exchange id (default: binance)")
    ap.add_argument("--since", default="2020-01-01")
    ap.add_argument("--timeframes", default="4h,1d")
    ap.add_argument("--out", default="data/ohlcv")
    ap.add_argument("--symbols", default="", help="comma-separated bases, e.g. BTC,ETH")
    ap.add_argument("--symbols-file", default="")
    ap.add_argument("--top", type=int, default=150)
    ap.add_argument("--retries", type=int, default=5)
    a = ap.parse_args(argv)

    import ccxt

    client = getattr(ccxt, a.exchange)({"enableRateLimit": True, "timeout": 20_000, "options": {"defaultType": "spot"}})
    store = OhlcvStore(a.out, a.exchange)
    if a.symbols:
        bases = [s.strip().upper() for s in a.symbols.split(",") if s.strip()]
    elif a.symbols_file:
        bases = [l.strip().upper() for l in open(a.symbols_file) if l.strip() and not l.startswith("#")]
    else:
        log("selecting universe from CoinGecko ...")
        bases = select_universe(client, a.top)
    log(f"{len(bases)} symbols on {a.exchange}: {','.join(bases[:20])}{' ...' if len(bases) > 20 else ''}")
    markets = client.load_markets()
    since_ms = int(pd.Timestamp(a.since, tz="UTC").timestamp() * 1000)
    tfs = [t.strip() for t in a.timeframes.split(",")]
    for i, base in enumerate(bases, 1):
        if f"{base}/USDT" not in markets:
            for tf in tfs:
                store.update_manifest(base, tf, source=a.exchange, missing_reason="not listed on exchange (CCXT has current markets only)")
            log(f"[{i}/{len(bases)}] {base}: not listed — recorded in manifest")
            continue
        for tf in tfs:
            now_ms = int(time.time() * 1000)
            try:
                n = download_one(client, store, base, tf, since_ms, now_ms, a.retries)
                store.update_manifest(base, tf, source=a.exchange)
                log(f"[{i}/{len(bases)}] {base} {tf}: +{n} candles")
            except KeyboardInterrupt:
                log("interrupted — progress is saved; run the same command again to resume")
                return 130
            except Exception as e:  # noqa: BLE001
                store.update_manifest(base, tf, source=a.exchange, missing_reason=f"{type(e).__name__}: {str(e)[:200]}")
                log(f"[{i}/{len(bases)}] {base} {tf}: FAILED {type(e).__name__}: {str(e)[:120]}")
    m = store.manifest()
    log(f"done: {len(m['files'])} files, {len(m['missing'])} missing → {store.base}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
