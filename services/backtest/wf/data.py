"""ساخت پنل داده: کندل ۴ساعته، فاندینگ، ATR روزانه و فاکتورهای point-in-time هر نماد."""
from __future__ import annotations

import sys
from dataclasses import dataclass
from pathlib import Path

import numpy as np
import pandas as pd

ROOT = Path(__file__).resolve().parents[3]
sys.path.insert(0, str(ROOT / "services" / "data-pipeline"))
sys.path.insert(0, str(ROOT / "services" / "quant-engine"))

from pipeline.binance_archive import DATA_DIR, load_funding, load_klines  # noqa: E402
from pipeline.fear_greed import load_fear_greed  # noqa: E402
from pipeline.universe import candidates, pair_of  # noqa: E402
from engine.factors import daily_atr, factor_frame  # noqa: E402

BAR = pd.Timedelta(hours=4)


@dataclass
class Panel:
    symbols: list[str]
    index: pd.DatetimeIndex
    open: pd.DataFrame
    high: pd.DataFrame
    low: pd.DataFrame
    close: pd.DataFrame
    quote_volume: pd.DataFrame
    atr: pd.DataFrame
    has_futures: dict[str, bool]
    funding: dict[str, pd.Series]
    factors: dict[str, pd.DataFrame]  # ستون‌ها: technical, derivatives, sentiment, ...
    fear_greed: pd.Series


def build_panel(start: str = "2022-01", end: str = "2024-12", interval: str = "4h") -> Panel:
    cache = DATA_DIR / "panel" / f"{start}_{end}_{interval}.pkl"
    if cache.exists():
        return pd.read_pickle(cache)
    fg = load_fear_greed()
    frames, fundings, facs = {}, {}, {}
    for sym in candidates():
        pair = pair_of(sym)
        df = load_klines(pair, interval, start, end)
        if len(df) < 400:
            continue
        df = df[~df.index.duplicated()]
        f = load_funding(pair, start, end)
        frames[sym] = df
        fundings[sym] = f
        facs[sym] = factor_frame(df, f if len(f) else None, fg)
    idx = pd.date_range(min(d.index.min() for d in frames.values()), max(d.index.max() for d in frames.values()), freq=BAR, tz="UTC")
    col = lambda c: pd.DataFrame({s: d[c].reindex(idx) for s, d in frames.items()})  # noqa: E731
    panel = Panel(
        symbols=list(frames),
        index=idx,
        open=col("open"),
        high=col("high"),
        low=col("low"),
        close=col("close"),
        quote_volume=col("quote_volume"),
        atr=pd.DataFrame({s: daily_atr(d).reindex(idx) for s, d in frames.items()}),
        has_futures={s: len(fundings[s]) > 0 for s in frames},
        funding=fundings,
        factors={s: facs[s].reindex(idx) for s in frames},
        fear_greed=fg,
    )
    cache.parent.mkdir(parents=True, exist_ok=True)
    pd.to_pickle(panel, cache)
    return panel


def monthly_universe(p: Panel, month_start: pd.Timestamp, top_n: int = 40, min_history_days: int = 90) -> list[str]:
    """جهان ماه: بیشترین حجم دلاری ۳۰ روز قبل از شروع ماه، بین نمادهایی که دست‌کم
    min_history_days روز سابقه داشتند. فقط داده قبل از month_start خوانده می‌شود."""
    before = p.quote_volume.loc[: month_start - BAR]
    if before.empty:
        return []
    window = before.iloc[-180:]  # ۳۰ روز × ۶ کندل
    first_seen = before.apply(lambda s: s.first_valid_index())
    age_ok = [s for s in p.symbols if first_seen[s] is not None and (month_start - first_seen[s]).days >= min_history_days]
    alive = [s for s in age_ok if np.isfinite(before[s].iloc[-6:]).any()]  # هنوز معامله می‌شود
    vol = window[alive].sum().sort_values(ascending=False)
    return list(vol.index[:top_n])
