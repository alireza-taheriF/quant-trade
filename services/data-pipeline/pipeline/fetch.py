"""دانلود همه داده لازم برای بک‌تست.

python -m pipeline.fetch --start 2022-01 --end 2024-12 --interval 4h
"""
from __future__ import annotations

import argparse

from .binance_archive import download, funding_job, kline_job, months
from .fear_greed import load_fear_greed
from .universe import candidates, pair_of


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--start", default="2022-01")
    ap.add_argument("--end", default="2024-12")
    ap.add_argument("--interval", default="4h")
    a = ap.parse_args()
    pairs = [pair_of(s) for s in candidates()]
    ms = months(a.start, a.end)
    print(f"{len(pairs)} candidates × {len(ms)} months")
    k = download([kline_job(p, a.interval, m) for p in pairs for m in ms])
    print(f"klines: {sum(k.values())} files present, {len(k) - sum(k.values())} not listed")
    f = download([funding_job(p, m) for p in pairs for m in ms])
    print(f"funding: {sum(f.values())} files present")
    fg = load_fear_greed(refresh=True)
    print(f"fear&greed: {len(fg)} days, {fg.index.min().date()} → {fg.index.max().date()}")


if __name__ == "__main__":
    main()
