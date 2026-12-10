"""خواندن کندل‌های Binance اسپات از کش static-klines (github.com/finom/static-klines).

این کش همان پاسخ REST عمومی Binance است (open_time, open, high, low, close, volume,
close_time, quote_volume, trades, taker_buy_base, taker_buy_quote, ignore) که روزانه
به‌روز می‌شود و برای ۱۰ جفت USDT اصلی، تایم‌فریم‌های 15m/30m/1h را دارد.

    git clone --depth 1 https://github.com/finom/static-klines
    load_symbol("path/to/static-klines/.klines-cache", "BTCUSDT", "15m")

خروجی: DataFrame با ایندکس زمان باز شدن کندل (UTC) و ستون‌های عددی.
کندل در حال تشکیل (close_time > now) حذف می‌شود.
"""
from __future__ import annotations

import json
from pathlib import Path

import pandas as pd

SYMBOLS = (
    "BTCUSDT", "ETHUSDT", "SOLUSDT", "XRPUSDT", "BNBUSDT",
    "ADAUSDT", "DOGEUSDT", "AVAXUSDT", "LINKUSDT", "DOTUSDT",
)
INTERVALS = {"15m": "15min", "30m": "30min", "1h": "1h", "4h": "4h", "1d": "1D"}
COLS = [
    "open_time", "open", "high", "low", "close", "volume", "close_time",
    "quote_volume", "trades", "taker_buy_base", "taker_buy_quote", "ignore",
]
NUMERIC = ["open", "high", "low", "close", "volume", "quote_volume", "trades", "taker_buy_quote"]


def load_symbol(cache_dir: str | Path, symbol: str, interval: str, now: pd.Timestamp | None = None) -> pd.DataFrame:
    folder = Path(cache_dir) / symbol / interval
    rows: list[list] = []
    for f in sorted(folder.glob("*.json")):
        if f.stat().st_size < 10:
            continue
        rows.extend(json.loads(f.read_text()))
    if not rows:
        raise FileNotFoundError(f"no candles in {folder}")
    df = pd.DataFrame(rows, columns=COLS)
    df["open_time"] = pd.to_datetime(df["open_time"], unit="ms", utc=True)
    df["close_time"] = pd.to_datetime(df["close_time"], unit="ms", utc=True)
    now = now or pd.Timestamp.now(tz="UTC")
    df = df[df["close_time"] < now]
    df = df.drop_duplicates("open_time").set_index("open_time").sort_index()
    out = df[NUMERIC].astype(float)
    # فاصله‌های خالی (قطعی صرافی) را پر نمی‌کنیم؛ گزارش می‌شوند.
    out.attrs["gaps"] = int((out.index.to_series().diff() > pd.Timedelta(INTERVALS[interval])).sum())
    return out


def load_panel(cache_dir: str | Path, interval: str, symbols=SYMBOLS) -> dict[str, pd.DataFrame]:
    return {s: load_symbol(cache_dir, s, interval) for s in symbols}
