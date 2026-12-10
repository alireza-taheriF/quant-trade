import sys
from pathlib import Path

import numpy as np
import pytest

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from pipeline.market_data import DataUnavailable, MarketData, unified_symbol  # noqa: E402

H = 3_600_000
NOW = 1_765_000_000_000 // H * H + 1800_000  # وسط یک ساعت


class FakeEx:
    def __init__(self, fail=False, n=50):
        self.fail, self.n, self.calls = fail, n, []

    def fetch_ohlcv(self, sym, tf, since=None, limit=500):
        self.calls.append((sym, tf, since, limit))
        if self.fail:
            raise RuntimeError("451 restricted location")
        start = since if since is not None else NOW - self.n * H + H // 2 - H // 2 - (H // 2)
        start = start // H * H
        out = []
        for i in range(min(limit, 3 if since is not None else self.n + 1)):
            t = start + i * H
            if t > NOW:
                break
            out.append([t, 1.0 + i, 2.0 + i, 0.5 + i, 1.5 + i, 10.0])
        return out

    def fetch_ticker(self, sym):
        if self.fail:
            raise RuntimeError("down")
        return {"symbol": sym, "bid": 1, "ask": 2, "last": 1.5}


def md(**clients):
    return MarketData(list(clients), "spot", factory=lambda ex, mt: clients[ex], now_ms=lambda: NOW)


def test_unified_symbols():
    assert unified_symbol("btc") == "BTC/USDT"
    assert unified_symbol("BTC", market_type="swap") == "BTC/USDT:USDT"
    assert unified_symbol("ETH/USDT") == "ETH/USDT"


def test_fallback_to_next_exchange_and_source_recorded():
    a, b = FakeEx(fail=True), FakeEx()
    df = md(binance=a, bingx=b).ohlcv("BTC", "1h", limit=20)
    assert df.attrs["source"] == "bingx" and len(df) <= 20
    assert a.calls and b.calls[0][0] == "BTC/USDT"


def test_only_closed_candles_and_schema():
    df = md(x=FakeEx()).ohlcv("BTC", "1h", limit=100)
    last_open = df.index[-1].value // 1_000_000
    assert last_open + H <= NOW                      # کندل جاری حذف شده
    assert list(df.columns) == ["open", "high", "low", "close", "volume", "quote_volume", "taker_buy_quote"]
    assert np.allclose(df.quote_volume, df.volume * df.close) and df.taker_buy_quote.isna().all()


def test_pagination_with_since():
    ex = FakeEx()
    since = NOW - 10 * H
    df = md(x=ex).ohlcv("BTC", "1h", since_ms=since // H * H, limit=3)
    assert len(ex.calls) > 1 and df.index.is_monotonic_increasing and not df.index.duplicated().any()


def test_all_fail_raises():
    with pytest.raises(DataUnavailable):
        md(a=FakeEx(fail=True), b=FakeEx(fail=True)).ticker("BTC")
