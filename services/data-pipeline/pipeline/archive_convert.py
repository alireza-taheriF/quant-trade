"""تبدیل آرشیو static-klines (۱۰ ارز) به قالب OhlcvStore، تا پایپ‌لاین فاز ۳ فقط یک قالب ببیند.

    python -m pipeline.archive_convert --cache /path/to/static-klines/.klines-cache --out data/ohlcv

خروجی زیر <out>/binance/ (کش static-klines همان پاسخ REST بایننس اسپات است). اگر بعداً فایل‌های
دانلودر ۱۰۰ ارز در همین پوشه قرار بگیرند، نمادهای مشترک با داده دانلودر ادغام می‌شوند (بدون تکرار).
"""
from __future__ import annotations

import argparse

from .ohlcv_store import COLUMNS, OhlcvStore
from .static_klines import SYMBOLS, load_symbol


def convert(cache: str, out: str, timeframes=("4h", "1d"), symbols=SYMBOLS) -> dict[str, int]:
    store = OhlcvStore(out, "binance")
    counts = {}
    for pair in symbols:
        base = pair.removesuffix("USDT")
        for tf in timeframes:
            df = load_symbol(cache, pair, tf)
            counts[f"{tf}/{base}"] = store.append(base, tf, df[COLUMNS])
            store.update_manifest(base, tf, source="static-klines (Binance spot REST cache)")
    return counts


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("--cache", required=True)
    ap.add_argument("--out", default="data/ohlcv")
    a = ap.parse_args()
    for k, v in convert(a.cache, a.out).items():
        print(k, v)
