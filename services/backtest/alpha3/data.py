"""داده فاز ۳: کندل ۴ ساعته و روزانه از OhlcvStore، و یونیورس point-in-time.

پایپ‌لاین فقط این ماژول را برای داده صدا می‌زند. هر نمادی که فایل 4h و 1d در مخزن داشته باشد
خودکار وارد می‌شود؛ پس آرشیو ۱۰ ارز فعلی و فایل‌های ۱۰۰ ارز دانلودر بدون تغییر کد کار می‌کنند.

یونیورس روزانه (point-in-time، فقط با داده تا روز قبل):
- دست‌کم min_history_days کندل روزانه سابقه
- میانه ۳۰ روزه حجم دلاری روزانه ≥ min_volume_usd
- حداکثر top_n نماد با بیشترین میانه حجم
(اسپرد و عمق دفتر سفارش برای گذشته موجود نیست؛ آن بخش فیلتر فقط در اسنپ‌شات‌های زنده اعمال می‌شود.)
"""
from __future__ import annotations

import sys
from dataclasses import dataclass
from pathlib import Path

import numpy as np
import pandas as pd

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "data-pipeline"))
sys.path.insert(0, str(ROOT / "quant-engine"))

from pipeline.ohlcv_store import OhlcvStore  # noqa: E402

STABLE_OR_WRAPPED = None  # از universe_denylist.json خوانده می‌شود


def _denylist() -> set[str]:
    from pipeline.universe_filter import load_denylist

    return set(load_denylist())


@dataclass
class Market:
    h4: dict[str, pd.DataFrame]
    d1: dict[str, pd.DataFrame]
    universe: pd.DataFrame  # ایندکس روز (UTC)، ستون نماد، True اگر آن روز در یونیورس است
    btc: str = "BTC"

    @property
    def symbols(self) -> list[str]:
        return list(self.h4)


def daily_universe(d1: dict[str, pd.DataFrame], top_n: int = 100, min_volume_usd: float = 20e6,
                   min_history_days: int = 90) -> pd.DataFrame:
    """True در روز D یعنی نماد در روز D قابل معامله است؛ فقط با داده تا پایان روز D−1 ساخته می‌شود."""
    idx = pd.date_range(min(d.index.min() for d in d1.values()), max(d.index.max() for d in d1.values()), freq="1D")
    vol = pd.DataFrame({s: d["quote_volume"].reindex(idx) for s, d in d1.items()})
    med = vol.rolling(30, min_periods=20).median().shift(1)
    hist = vol.notna().cumsum().shift(1)
    ok = (med >= min_volume_usd) & (hist >= min_history_days)
    rank = med.where(ok).rank(axis=1, ascending=False)
    return ok & (rank <= top_n)


def load_market(store_root: str | Path, exchange: str = "binance", start: str = "2019-01-01", end: str | None = None,
                top_n: int = 100, min_volume_usd: float = 20e6, min_history_days: int = 90) -> Market:
    st = OhlcvStore(store_root, exchange)
    deny = _denylist()
    syms = [s for s in st.symbols("4h") if s in set(st.symbols("1d")) and s not in deny]
    if "BTC" not in syms:
        raise ValueError("BTC 4h/1d is required (regime filter)")
    t0 = pd.Timestamp(start, tz="UTC")
    t1 = pd.Timestamp(end, tz="UTC") if end else None
    cut = lambda d: d[(d.index >= t0) & ((d.index < t1) if t1 is not None else True)]
    h4 = {s: cut(st.read(s, "4h")) for s in syms}
    d1 = {s: cut(st.read(s, "1d")) for s in syms}
    h4 = {s: d for s, d in h4.items() if len(d) > 300}
    d1 = {s: d1[s] for s in h4}
    return Market(h4, d1, daily_universe(d1, top_n, min_volume_usd, min_history_days))
