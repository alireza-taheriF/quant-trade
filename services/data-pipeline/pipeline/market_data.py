"""لایه داده مستقل از صرافی، روی CCXT.

همه دریافت داده زنده (کندل، تیکر، دفتر سفارش) از این ماژول می‌گذرد تا هر صرافی که CCXT
پشتیبانی می‌کند (اسپات یا فیوچرز) فقط با شناسه‌اش وصل شود:

    md = MarketData.from_env()                 # DATA_EXCHANGES="binance,bingx" ، DATA_MARKET_TYPE="spot"
    df = md.ohlcv("BTC", "1h", limit=500)      # فقط کندل‌های بسته‌شده

- چند صرافی به ترتیب امتحان می‌شوند (fallback). خروجی منبع واقعی را در df.attrs["source"] دارد.
- نماد یکپارچه CCXT ساخته می‌شود: اسپات "BTC/USDT"، فیوچرز دائمی "BTC/USDT:USDT".
- ستون quote_volume اگر صرافی ندهد، volume × close تخمین زده می‌شود (attrs["quote_volume_estimated"]).
  ستون taker_buy_quote در CCXT استاندارد نیست → NaN (مدل‌ها باید NaN را تحمل کنند).

آرشیو آفلاین بک‌تست (pipeline.static_klines) جدا می‌ماند، چون داده تاریخی فایل است نه اتصال
زنده؛ خروجی‌اش همان ستون‌ها را دارد.
"""
from __future__ import annotations

import os
import time
from dataclasses import dataclass
from typing import Any, Callable, Iterable

import numpy as np
import pandas as pd

TF_MS = {"1m": 60_000, "5m": 300_000, "15m": 900_000, "30m": 1_800_000, "1h": 3_600_000, "4h": 14_400_000, "1d": 86_400_000}
COLUMNS = ["open", "high", "low", "close", "volume", "quote_volume", "taker_buy_quote"]


class DataUnavailable(RuntimeError):
    pass


def unified_symbol(base: str, quote: str = "USDT", market_type: str = "spot") -> str:
    base = base.upper()
    if "/" in base:
        return base
    return f"{base}/{quote}:{quote}" if market_type in ("swap", "future", "futures") else f"{base}/{quote}"


def _default_factory(exchange_id: str, market_type: str):
    import ccxt  # import تنبل: تست‌ها بدون شبکه با کلاینت جعلی اجرا می‌شوند

    cls = getattr(ccxt, exchange_id, None)
    if cls is None:
        raise ValueError(f"unknown CCXT exchange id: {exchange_id}")
    return cls({"enableRateLimit": True, "timeout": 10_000, "options": {"defaultType": "swap" if market_type in ("swap", "futures") else "spot"}})


@dataclass
class MarketData:
    exchanges: list[str]
    market_type: str = "spot"
    factory: Callable[[str, str], Any] = _default_factory
    now_ms: Callable[[], int] = lambda: int(time.time() * 1000)

    def __post_init__(self):
        self._clients: dict[str, Any] = {}

    @classmethod
    def from_env(cls, **kw) -> "MarketData":
        ex = [e.strip() for e in os.environ.get("DATA_EXCHANGES", "binance,bingx").split(",") if e.strip()]
        return cls(ex, os.environ.get("DATA_MARKET_TYPE", "spot"), **kw)

    def client(self, exchange_id: str):
        if exchange_id not in self._clients:
            self._clients[exchange_id] = self.factory(exchange_id, self.market_type)
        return self._clients[exchange_id]

    def _try(self, fn: Callable[[Any, str], Any], what: str, exchanges: Iterable[str] | None = None):
        errors = []
        for ex in exchanges or self.exchanges:
            try:
                return ex, fn(self.client(ex), ex)
            except Exception as e:  # noqa: BLE001 — هر خطای صرافی → صرافی بعدی
                errors.append(f"{ex}: {type(e).__name__}: {str(e)[:120]}")
        raise DataUnavailable(f"{what} unavailable on {list(exchanges or self.exchanges)}: {errors}")

    def symbol(self, base: str, quote: str = "USDT") -> str:
        return unified_symbol(base, quote, self.market_type)

    def ohlcv(self, base_or_symbol: str, timeframe: str, limit: int = 500, since_ms: int | None = None,
              until_ms: int | None = None, exchanges: Iterable[str] | None = None) -> pd.DataFrame:
        """کندل‌های بسته‌شده. با since_ms صفحه‌به‌صفحه تا until_ms (یا اکنون) جلو می‌رود."""
        sym = self.symbol(base_or_symbol)
        step = TF_MS[timeframe]

        def fetch(c, _ex):
            rows: list[list] = []
            if since_ms is None:
                rows = c.fetch_ohlcv(sym, timeframe, limit=limit + 1)
            else:
                cursor, end = since_ms, until_ms or self.now_ms()
                while cursor < end:
                    batch = c.fetch_ohlcv(sym, timeframe, since=cursor, limit=min(1000, limit))
                    if not batch:
                        break
                    rows.extend(batch)
                    nxt = batch[-1][0] + step
                    if nxt <= cursor:
                        break
                    cursor = nxt
            if not rows:
                raise DataUnavailable("empty")
            return rows

        src, rows = self._try(fetch, f"ohlcv {sym} {timeframe}", exchanges)
        df = pd.DataFrame(rows, columns=["t", "open", "high", "low", "close", "volume"][: len(rows[0])])
        df = df.drop_duplicates("t").sort_values("t")
        # فقط کندل بسته‌شده: باز شدن + طول کندل ≤ اکنون
        df = df[df["t"] + step <= self.now_ms()]
        if until_ms is not None:
            df = df[df["t"] < until_ms]
        df.index = pd.to_datetime(df.pop("t"), unit="ms", utc=True)
        df = df.astype(float)
        df["quote_volume"] = df["volume"] * df["close"]
        df["taker_buy_quote"] = np.nan
        df = df[COLUMNS]
        if since_ms is None:
            df = df.iloc[-limit:]
        df.attrs.update({"source": src, "symbol": sym, "timeframe": timeframe, "quote_volume_estimated": True})
        return df

    def ticker(self, base_or_symbol: str, exchanges: Iterable[str] | None = None) -> dict:
        sym = self.symbol(base_or_symbol)
        src, t = self._try(lambda c, _e: c.fetch_ticker(sym), f"ticker {sym}", exchanges)
        return {**t, "source": src}

    def tickers(self, exchange_id: str) -> dict[str, dict]:
        """همه تیکرهای یک صرافی (برای یونیورس). کلید = نماد یکپارچه."""
        return self.client(exchange_id).fetch_tickers()

    def order_book(self, exchange_id: str, symbol: str, limit: int = 100) -> dict:
        return self.client(exchange_id).fetch_order_book(symbol, limit)

    def markets(self, exchange_id: str) -> dict[str, dict]:
        c = self.client(exchange_id)
        return c.load_markets()
