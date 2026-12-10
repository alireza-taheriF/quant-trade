"""یونیورس با CoinGecko و صرافی جعلی. سناریو: هر قاعده حذف یک کوین مخصوص به خودش دارد."""
import os
import sys
from datetime import date, datetime, timezone
from pathlib import Path

import numpy as np
import pytest

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from pipeline.market_data import MarketData  # noqa: E402
from pipeline.universe_filter import CoinGecko, UniverseConfig, build_universe, load_denylist, save_snapshot, universe_on  # noqa: E402

NOW = datetime(2026, 12, 10, 12, tzinfo=timezone.utc)
D = 86_400_000
NOW_MS = int(NOW.timestamp() * 1000)

# نماد: (مارکت‌کپ، قیمت، حجم روزانه $، اسپرد٪، عمق ±۱٪ $، روزهای سابقه، لیست؟، سری قیمت)
rng = np.random.default_rng(0)
eth_path = 3000 * np.exp(np.cumsum(rng.normal(0, 0.03, 130)))
COINS = {
    "BTC": (2e12, 90000, 3e9, 0.01, 5e6, 130, True, None),
    "ETH": (4e11, 3000, 1.5e9, 0.01, 3e6, 130, True, eth_path),
    "SOL": (8e10, 150, 6e8, 0.02, 1e6, 130, True, None),
    "XRP": (7e10, 2, 4e8, 0.03, 8e5, 130, True, None),
    "USDT": (1.8e11, 1, 5e10, 0.001, 9e7, 130, True, None),        # دسته Stablecoins
    "WBTC": (1e10, 90000, 3e7, 0.05, 4e5, 130, True, None),        # دسته Wrapped-Tokens
    "PAXG": (1e9, 2600, 5e7, 0.05, 5e5, 130, True, None),          # فهرست ثابت
    "LOWV": (5e9, 10, 5e6, 0.05, 3e5, 130, True, None),            # حجم کم
    "WIDE": (5e9, 10, 5e7, 0.40, 3e5, 130, True, None),            # اسپرد بالا
    "THIN": (5e9, 10, 5e7, 0.05, 1e5, 130, True, None),            # دفتر سفارش کم‌عمق
    "NEWC": (5e9, 10, 5e7, 0.05, 3e5, 40, True, None),             # تازه‌لیست
    "PEGX": (4e9, 1.001, 5e7, 0.01, 1e6, 130, True, "stable"),      # استیبل بدون برچسب
    "BETH": (3e9, 3000, 5e7, 0.05, 3e5, 130, True, eth_path),      # تکرار ETH (پل‌شده بی‌برچسب) — در فهرست ثابت هم هست
    "SETH": (3e9, 3000, 5e7, 0.05, 3e5, 130, True, eth_path * 1.0001),  # تکرار ETH فقط با همبستگی
    "NOLS": (2e9, 10, 5e7, 0.05, 3e5, 130, False, None),           # روی صرافی هدف نیست
}


class FakeCG(CoinGecko):
    def __init__(self):
        super().__init__(get=self.get)

    def get(self, path, params):
        if path == "/coins/categories/list":
            return [{"category_id": "stablecoins", "name": "Stablecoins"}, {"category_id": "wrapped-tokens", "name": "Wrapped-Tokens"}]
        if path == "/coins/markets":
            cat = params.get("category")
            if cat == "stablecoins":
                return [{"symbol": "usdt"}]
            if cat == "wrapped-tokens":
                return [{"symbol": "wbtc"}]
            rows = sorted(COINS.items(), key=lambda kv: -kv[1][0])
            return [{"id": s.lower(), "symbol": s.lower(), "name": s, "market_cap": v[0], "market_cap_rank": i + 1, "current_price": v[1]}
                    for i, (s, v) in enumerate(rows)]
        raise AssertionError(path)


class FakeEx:
    def load_markets(self):
        return {f"{s}/USDT": {"active": True} for s, v in COINS.items() if v[6]}

    def fetch_tickers(self):
        out = {}
        for s, v in COINS.items():
            px, sp = v[1], v[3] / 100
            out[f"{s}/USDT"] = {"bid": px * (1 - sp / 2), "ask": px * (1 + sp / 2)}
        return out

    def fetch_ohlcv(self, sym, tf, since=None, limit=500):
        s = sym.split("/")[0]
        v = COINS[s]
        n = v[5]
        start = NOW_MS // D * D - n * D
        if since is not None and since > start + (n - 1) * D:
            return []
        path = v[7]
        if isinstance(path, str):
            closes = 1.0 + rng.normal(0, 0.001, n)
        elif path is not None:
            closes = path[-n:]
        else:
            closes = v[1] * np.exp(np.cumsum(np.random.default_rng(hash(s) % 2**32).normal(0, 0.03, n)))
        t0 = max(start, since or start)
        return [[start + i * D, c, c * 1.01, c * 0.99, c, v[2] / c] for i, c in enumerate(closes) if start + i * D >= t0][:limit]

    def fetch_order_book(self, sym, limit=100):
        s = sym.split("/")[0]
        v = COINS[s]
        px, depth = v[1], v[4]
        return {"bids": [[px * 0.995, depth / px / 0.995]], "asks": [[px * 1.005, depth / px / 1.005]]}


def build(top_n=3):
    md = MarketData(["fake"], "spot", factory=lambda e, m: FakeEx(), now_ms=lambda: NOW_MS)
    return build_universe(FakeCG(), md, ["fake"], UniverseConfig(top_n=top_n), denylist=load_denylist(), now=NOW)


def test_each_rule_excludes_its_coin():
    u = build(top_n=10)
    r = u["reasons_excluded"].to_dict()
    assert "STABLECOIN" in r["USDT"]
    assert "WRAPPED_OR_STAKED" in r["WBTC"]
    assert "TOKENIZED_COMMODITY" in r["PAXG"]
    assert "LOW_VOLUME" in r["LOWV"]
    assert "WIDE_SPREAD" in r["WIDE"]
    assert "THIN_BOOK" in r["THIN"]
    assert "SHORT_HISTORY" in r["NEWC"]
    assert "STABLE_BEHAVIOR" in r["PEGX"]
    assert "DUPLICATE_ASSET" in r["SETH"]
    assert "NOT_LISTED" in r["NOLS"]
    assert set(u[u.included].index) == {"BTC", "ETH", "SOL", "XRP"}


def test_ranking_uses_liquidity_not_market_cap_and_top_n():
    u = build(top_n=3)
    inc = u[u.included].sort_values("rank")
    assert list(inc.index) == ["BTC", "ETH", "SOL"]
    assert "BELOW_TOP_N" in u.loc["XRP", "reasons_excluded"]
    assert u.attrs["snapshot_date"] == "2026-12-10"


DB = os.environ.get("TEST_DATABASE_URL")


@pytest.mark.skipif(not DB, reason="TEST_DATABASE_URL not set")
def test_snapshot_point_in_time():
    import psycopg

    u = build(top_n=3)
    with psycopg.connect(DB) as conn:
        conn.execute("DELETE FROM universe_snapshots")
        save_snapshot(conn, u)
        save_snapshot(conn, u)  # تکرار همان روز = بازنویسی، نه رکورد دوباره
        assert universe_on(conn, date(2026, 12, 10), "fake") == ["BTC", "ETH", "SOL"]
        assert universe_on(conn, date(2026, 12, 9), "fake") == []      # قبل از اولین اسنپ‌شات چیزی نیست
        assert universe_on(conn, date(2026, 12, 20), "fake") == ["BTC", "ETH", "SOL"]
        n = conn.execute("SELECT COUNT(*) FROM universe_snapshots").fetchone()[0]
        assert n == len(COINS)
