"""فیلتر یونیورس «۱۰۰ ارز برتر با پشتوانه» (طراحی تأییدشده فاز ۲).

۱. فهرست اولیه: ۲۵۰ ارز اول مارکت‌کپ از CoinGecko (/coins/markets).
۲. حذف‌ها (هر کوین می‌تواند چند دلیل داشته باشد؛ همه در اسنپ‌شات ثبت می‌شوند):
   - STABLECOIN / WRAPPED_OR_STAKED / TOKENIZED_COMMODITY: دسته‌های CoinGecko (شناسه‌ها در زمان اجرا از
     /coins/categories/list با نام پیدا می‌شوند) + فهرست ثابت نسخه‌دار universe_denylist.json
   - STABLE_BEHAVIOR: قیمت ۰٫۹۸ تا ۱٫۰۲ دلار با نوسان روزانه ۳۰ روزه کمتر از ۱٪ (استیبل بدون برچسب)
   - NOT_LISTED: هیچ صرافی هدف جفت X/USDT (یا قرارداد دائمی) ندارد
   - LOW_VOLUME: میانه ۷ روزه حجم روزانه روی صرافی‌های هدف (جمع) < ۲۰ میلیون دلار
   - WIDE_SPREAD: بهترین اسپرد بین صرافی‌های هدف > ۰٫۱۵٪
   - THIN_BOOK: عمق ±۱٪ (کمینه دو سمت) در بهترین صرافی < ۲۵۰ هزار دلار
   - SHORT_HISTORY: کمتر از ۹۰ کندل روزانه روی هر صرافی هدف
   - DUPLICATE_ASSET: همبستگی بازده روزانه ۳۰ روزه > ۰٫۹۹ با یک کوین بالاتر (رپ/پل بدون برچسب)
۳. رتبه: میانگین وزنی رتبه صدکی — ۵۰٪ حجم، ۳۰٪ عمق، ۲۰٪ معکوس اسپرد. مارکت‌کپ فقط برای ورود
   به فهرست اولیه است، نه رتبه.
۴. ۱۰۰ کوین اول included؛ همه کاندیداها (با دلایل حذف) در universe_snapshots ذخیره می‌شوند تا
   بک‌تست هر روز فقط یونیورس همان روز را ببیند (ضد سوگیری بقا).

نقدشوندگی از لایه CCXT (pipeline.market_data) خوانده می‌شود؛ صرافی‌ها با UNIVERSE_EXCHANGES یا
DATA_EXCHANGES تعیین می‌شوند.
"""
from __future__ import annotations

import json
import os
from dataclasses import dataclass, field
from datetime import date, datetime, timedelta, timezone
from pathlib import Path
from typing import Any, Callable

import numpy as np
import pandas as pd

from .market_data import MarketData

CG_BASE = "https://api.coingecko.com/api/v3"
DENYLIST_PATH = Path(__file__).with_name("universe_denylist.json")


@dataclass
class UniverseConfig:
    top_n: int = 100
    candidates: int = 250
    min_volume_usd: float = 20_000_000
    max_spread_pct: float = 0.15
    min_depth_usd: float = 250_000
    depth_band_pct: float = 1.0
    min_history_days: int = 90
    dup_corr: float = 0.99
    stable_band: tuple[float, float] = (0.98, 1.02)
    stable_max_vol: float = 0.01
    weights: dict = field(default_factory=lambda: {"volume": 0.5, "depth": 0.3, "spread": 0.2})
    # نام دسته‌ها در CoinGecko → دلیل حذف (شناسه‌ها در زمان اجرا پیدا می‌شوند)
    excluded_categories: dict = field(default_factory=lambda: {
        "Stablecoins": "STABLECOIN",
        "Wrapped-Tokens": "WRAPPED_OR_STAKED",
        "Liquid Staking Tokens": "WRAPPED_OR_STAKED",
        "Liquid Restaking Tokens": "WRAPPED_OR_STAKED",
        "Liquid Staked ETH": "WRAPPED_OR_STAKED",
        "Bridged-Tokens": "WRAPPED_OR_STAKED",
        "Tokenized Gold": "TOKENIZED_COMMODITY",
        "Tokenized Commodities": "TOKENIZED_COMMODITY",
    })


def load_denylist(path: Path = DENYLIST_PATH) -> dict[str, str]:
    data = json.loads(path.read_text())
    return {sym.upper(): reason for reason, syms in data["symbols"].items() for sym in syms}


class CoinGecko:
    """دسترسی حداقلی به CoinGecko. get(path, params) → JSON. در تست با جعلی جایگزین می‌شود."""

    def __init__(self, get: Callable[[str, dict], Any] | None = None):
        self._get = get or self._http_get

    @staticmethod
    def _http_get(path: str, params: dict):
        import httpx

        headers = {"accept": "application/json"}
        if os.environ.get("COINGECKO_API_KEY"):
            headers["x-cg-demo-api-key"] = os.environ["COINGECKO_API_KEY"]
        r = httpx.get(CG_BASE + path, params=params, headers=headers, timeout=20)
        r.raise_for_status()
        return r.json()

    def markets(self, per_page: int = 250, page: int = 1, category: str | None = None) -> list[dict]:
        p = {"vs_currency": "usd", "order": "market_cap_desc", "per_page": per_page, "page": page}
        if category:
            p["category"] = category
        return self._get("/coins/markets", p)

    def category_ids(self) -> dict[str, str]:
        """نام دسته → شناسه."""
        return {c["name"]: c["category_id"] for c in self._get("/coins/categories/list", {})}


def _depth_usd(book: dict, mid: float, band_pct: float) -> float:
    lo, hi = mid * (1 - band_pct / 100), mid * (1 + band_pct / 100)
    bids = sum(p * a for p, a, *_ in book.get("bids", []) if p >= lo)
    asks = sum(p * a for p, a, *_ in book.get("asks", []) if p <= hi)
    return min(bids, asks)


def _pct_rank(x: pd.Series, higher_is_better: bool = True) -> pd.Series:
    return x.rank(pct=True, ascending=higher_is_better)


def liquidity(md: MarketData, exchanges: list[str], symbols: list[str], cfg: UniverseConfig, now_ms: int) -> pd.DataFrame:
    """برای هر نماد: حجم (جمع میانه ۷ روزه صرافی‌ها)، بهترین اسپرد، بهترین عمق ±۱٪، سابقه، و سری بسته شدن روزانه."""
    rows = {s: {"vol_24h_usd": 0.0, "spread_pct": np.inf, "depth_1pct_usd": 0.0, "history_days": 0, "listed_on": [], "closes": None}
            for s in symbols}
    for ex in exchanges:
        try:
            markets = md.markets(ex)
            tickers = md.tickers(ex)
        except Exception:  # noqa: BLE001 — صرافی در دسترس نیست؛ بقیه ادامه می‌دهند
            continue
        for s in symbols:
            sym = md.symbol(s)
            m = markets.get(sym)
            if m is None or m.get("active") is False:
                continue
            t = tickers.get(sym) or {}
            bid, ask = t.get("bid"), t.get("ask")
            if not bid or not ask or bid <= 0 or ask <= 0:
                continue
            r = rows[s]
            r["listed_on"].append(ex)
            mid = (bid + ask) / 2
            r["spread_pct"] = min(r["spread_pct"], (ask - bid) / mid * 100)
            try:
                daily = md.ohlcv(s, "1d", since_ms=now_ms - 120 * 86_400_000, limit=200, exchanges=[ex])
            except Exception:  # noqa: BLE001
                daily = None
            if daily is not None and len(daily):
                r["history_days"] = max(r["history_days"], len(daily))
                r["vol_24h_usd"] += float(daily["quote_volume"].iloc[-7:].median())
                if r["closes"] is None or len(daily) > len(r["closes"]):
                    r["closes"] = daily["close"]
            # دفتر سفارش فقط برای نمادهایی که از نظر حجم شانس دارند (صرفه‌جویی در درخواست)
            if r["vol_24h_usd"] >= cfg.min_volume_usd * 0.25:
                try:
                    r["depth_1pct_usd"] = max(r["depth_1pct_usd"], _depth_usd(md.order_book(ex, sym, 100), mid, cfg.depth_band_pct))
                except Exception:  # noqa: BLE001
                    pass
    return pd.DataFrame.from_dict(rows, orient="index")


def build_universe(cg: CoinGecko, md: MarketData, exchanges: list[str], cfg: UniverseConfig = UniverseConfig(),
                   denylist: dict[str, str] | None = None, now: datetime | None = None) -> pd.DataFrame:
    now = now or datetime.now(timezone.utc)
    denylist = load_denylist() if denylist is None else denylist
    cands = pd.DataFrame(cg.markets(per_page=cfg.candidates))
    cands["symbol"] = cands["symbol"].str.upper()
    cands = cands.drop_duplicates("symbol")  # دو کوین با یک نماد → فقط بزرگ‌تر (ابهام در صرافی)
    reasons: dict[str, set[str]] = {s: set() for s in cands["symbol"]}

    ids = cg.category_ids()
    for name, reason in cfg.excluded_categories.items():
        cid = ids.get(name)
        if not cid:
            continue
        for c in cg.markets(per_page=250, category=cid):
            sym = str(c.get("symbol", "")).upper()
            if sym in reasons:
                reasons[sym].add(reason)
    for sym, reason in denylist.items():
        if sym in reasons:
            reasons[sym].add(reason)

    symbols = [s for s in cands["symbol"] if not reasons[s]]
    liq = liquidity(md, exchanges, symbols, cfg, int(now.timestamp() * 1000))

    for s in symbols:
        r = liq.loc[s]
        if not r["listed_on"]:
            reasons[s].add("NOT_LISTED")
            continue
        if r["vol_24h_usd"] < cfg.min_volume_usd:
            reasons[s].add("LOW_VOLUME")
        if r["spread_pct"] > cfg.max_spread_pct:
            reasons[s].add("WIDE_SPREAD")
        if r["depth_1pct_usd"] < cfg.min_depth_usd:
            reasons[s].add("THIN_BOOK")
        if r["history_days"] < cfg.min_history_days:
            reasons[s].add("SHORT_HISTORY")
        closes = r["closes"]
        if closes is not None and len(closes) >= 30:
            last30 = closes.iloc[-30:]
            vol = float(np.log(last30).diff().std())
            if cfg.stable_band[0] <= float(last30.iloc[-1]) <= cfg.stable_band[1] and vol < cfg.stable_max_vol:
                reasons[s].add("STABLE_BEHAVIOR")

    # تکراری: همبستگی بالا با کوینی که مارکت‌کپ بالاتری دارد و خودش حذف نشده
    alive = [s for s in cands["symbol"] if not reasons[s]]
    rets = pd.DataFrame({s: np.log(liq.loc[s, "closes"].iloc[-31:]).diff().dropna().reset_index(drop=True)
                         for s in alive if liq.loc[s, "closes"] is not None and len(liq.loc[s, "closes"]) >= 31})
    kept: list[str] = []
    for s in alive:
        if s in rets and any(k in rets and rets[s].corr(rets[k]) > cfg.dup_corr for k in kept):
            reasons[s].add("DUPLICATE_ASSET")
        else:
            kept.append(s)

    out = cands.set_index("symbol")[["id", "name", "market_cap", "market_cap_rank"]].copy()
    out = out.join(liq.drop(columns=["closes"]), how="left")
    out["reasons_excluded"] = [sorted(reasons[s]) for s in out.index]
    out["included"] = out["reasons_excluded"].map(len) == 0
    inc = out[out["included"]]
    w = cfg.weights
    score = (w["volume"] * _pct_rank(inc["vol_24h_usd"].astype(float)) + w["depth"] * _pct_rank(inc["depth_1pct_usd"].astype(float))
             + w["spread"] * _pct_rank(inc["spread_pct"].astype(float), higher_is_better=False))
    out["score"] = score
    order = score.sort_values(ascending=False).index
    top = list(order[: cfg.top_n])
    out.loc[[s for s in order if s not in top], "reasons_excluded"] = out.loc[[s for s in order if s not in top], "reasons_excluded"].map(lambda r: r + ["BELOW_TOP_N"])
    out["included"] = out.index.isin(top)
    out["rank"] = pd.Series({s: i + 1 for i, s in enumerate(top)})
    out.attrs.update({"snapshot_date": now.date().isoformat(), "exchange_set": ",".join(exchanges)})
    return out.sort_values(["included", "rank", "market_cap_rank"], ascending=[False, True, True])


def save_snapshot(conn, uni: pd.DataFrame) -> int:
    d, ex = uni.attrs["snapshot_date"], uni.attrs["exchange_set"]
    with conn.cursor() as cur:
        for sym, r in uni.iterrows():
            fin = lambda v: None if v is None or (isinstance(v, float) and not np.isfinite(v)) else float(v)
            cur.execute(
                """INSERT INTO universe_snapshots (snapshot_date, exchange_set, symbol, included, rank, score, mcap_usd, mcap_rank,
                                                   vol_24h_usd, spread_pct, depth_1pct_usd, history_days, reasons_excluded)
                   VALUES (%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s)
                   ON CONFLICT (snapshot_date, exchange_set, symbol) DO UPDATE SET included = EXCLUDED.included, rank = EXCLUDED.rank,
                     score = EXCLUDED.score, mcap_usd = EXCLUDED.mcap_usd, mcap_rank = EXCLUDED.mcap_rank, vol_24h_usd = EXCLUDED.vol_24h_usd,
                     spread_pct = EXCLUDED.spread_pct, depth_1pct_usd = EXCLUDED.depth_1pct_usd, history_days = EXCLUDED.history_days,
                     reasons_excluded = EXCLUDED.reasons_excluded""",
                (d, ex, sym, bool(r["included"]), None if pd.isna(r["rank"]) else int(r["rank"]), fin(r["score"]),
                 fin(r["market_cap"]), None if pd.isna(r["market_cap_rank"]) else int(r["market_cap_rank"]),
                 fin(r.get("vol_24h_usd")), fin(r.get("spread_pct")), fin(r.get("depth_1pct_usd")),
                 None if pd.isna(r.get("history_days")) else int(r["history_days"]), list(r["reasons_excluded"])),
            )
    conn.commit()
    return len(uni)


def universe_on(conn, day: date, exchange_set: str) -> list[str]:
    """یونیورس point-in-time: آخرین اسنپ‌شات تا همان روز (نه بعدش)."""
    with conn.cursor() as cur:
        cur.execute("""SELECT symbol FROM universe_snapshots WHERE exchange_set = %s AND included
                         AND snapshot_date = (SELECT MAX(snapshot_date) FROM universe_snapshots WHERE exchange_set = %s AND snapshot_date <= %s)
                       ORDER BY rank""", (exchange_set, exchange_set, day))
        return [r[0] for r in cur.fetchall()]


def main() -> None:
    import psycopg

    exchanges = [e.strip() for e in os.environ.get("UNIVERSE_EXCHANGES", os.environ.get("DATA_EXCHANGES", "binance,bingx")).split(",") if e.strip()]
    uni = build_universe(CoinGecko(), MarketData(exchanges, os.environ.get("DATA_MARKET_TYPE", "spot")), exchanges)
    with psycopg.connect(os.environ["DATABASE_URL"]) as conn:
        n = save_snapshot(conn, uni)
    print(f"{uni['included'].sum()} included of {n} candidates on {uni.attrs['exchange_set']} ({uni.attrs['snapshot_date']})")


if __name__ == "__main__":
    main()
