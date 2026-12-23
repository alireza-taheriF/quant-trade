"""Concurrent virtual ledgers. GET-only public data, no account or exchange keys.
Rebuild the fixed observation window on every run, without end-of-window sales.
"""
import argparse
import copy
import json
import subprocess
from concurrent.futures import ThreadPoolExecutor
from dataclasses import replace
from pathlib import Path
from types import SimpleNamespace
from urllib.parse import urlencode

import numpy as np
import pandas as pd

from alpha3.data import daily_universe
from alpha3.regime import regime_daily
from alpha4 import rotation
from alpha4.research70 import funding_average, limit_exit
from alpha4.research_balance import strategy
from alpha4.research_replay import path_for_day

START = pd.Timestamp("2026-12-24", tz="UTC")
END = START + pd.Timedelta(days=90)
DAY = pd.Timedelta(days=1)
BAR = pd.Timedelta(minutes=15)
SPOT = "https://data-api.binance.vision/api/v3/klines"
FUNDING = "https://fapi.binance.com/fapi/v1/fundingRate"


def public(url, **params):
    data = subprocess.check_output(["curl", "-q", "-fsS", "--max-time", "25", "--retry", "2",
                                    url+"?"+urlencode(params)])
    rows = json.loads(data)
    if not isinstance(rows, list) or not rows:
        raise ValueError(f"No data for {params['symbol']}")
    return rows


def get_snapshot(cache, today, refresh=True):
    spec = json.loads(Path(__file__).with_name("paper_vt20.json").read_text())["strategy"]
    symbols = spec["symbols_frozen"]
    cache.mkdir(parents=True, exist_ok=True)

    def download(symbol):
        path = cache / (symbol + ".json")
        if not refresh:
            return json.loads(path.read_text())
        if symbol == "funding":
            rows = public(FUNDING, symbol="BTCUSDT", limit=1000)
        else:
            rows = public(SPOT, symbol=symbol+"USDT", interval="1d", limit=500)
        path.write_text(json.dumps(rows))
        return rows

    with ThreadPoolExecutor(5) as pool:
        raw = dict(zip(symbols + ["funding"], pool.map(download, symbols + ["funding"])))
    data = {}
    for symbol in symbols:
        frame = pd.DataFrame(raw[symbol]).astype(float)
        frame.index = pd.to_datetime(frame[0], unit="ms", utc=True)
        if not frame.index.is_unique or not frame.index.is_monotonic_increasing:
            raise ValueError(f"Unordered bars for {symbol}")
        frame = frame.loc[:today].rename(columns={1:"open", 2:"high", 3:"low", 4:"close", 7:"quote_volume"})
        if today not in frame.index or today-DAY not in frame.index:
            raise ValueError(f"Stale candles for {symbol}")
        # Current daily OHLCV isn't final. Only use open as a preliminary price.
        frame.loc[today, ["high", "low", "close", "quote_volume"]] = np.nan
        data[symbol] = frame
    membership = daily_universe(data)
    market = SimpleNamespace(d1=data, universe=membership, btc="BTC")
    panel = rotation.build_panel(market, spec["regime_confirm_days"])
    breadth = regime_daily(data, membership)["breadth"]
    funding = funding_average(raw["funding"], membership.index)
    cfg = rotation.RotConfig(initial=1000., **spec["config"])
    return panel, cfg, breadth, funding


class Bars:
    """Cache completed 15m candles in ten-day batches. Never fill through a gap."""
    def __init__(self, cutoff, cache):
        self.cutoff = cutoff
        self.cache = cache
        self.cache.mkdir(parents=True, exist_ok=True)
        self.frames = {}

    def get(self, symbol, day):
        start = START + ((day - START).days // 10) * 10 * DAY
        end = min(start + 10 * DAY, self.cutoff)
        key = (symbol, start)
        if key not in self.frames:
            path = self.cache / f"{symbol}-{start.date()}.json"
            if end == start + 10 * DAY and path.exists():
                rows = json.loads(path.read_text())
            else:
                rows = public(SPOT, symbol=symbol+"USDT", interval="15m", limit=1000,
                              startTime=int(start.timestamp()*1000), endTime=int(end.timestamp()*1000)-1)
            frame = pd.DataFrame(rows).astype(float)
            frame.index = pd.to_datetime(frame[0], unit="ms", utc=True)
            self.frames[key] = frame[[1, 2, 3, 4]].loc[frame.index < end]
            if end == start + 10 * DAY and len(frame) == 960:
                path.write_text(json.dumps(rows))
        index = pd.date_range(day, min(day+DAY, end), freq=BAR, inclusive="left")
        bars = self.frames[key].reindex(index).to_numpy()
        if not np.isfinite(bars).all() or len(bars) < 2:
            raise ValueError(f"Incomplete 15m data {symbol} {day}")
        return bars


def book(snapshot, name, start, last, source):
    panel, cfg, breadth, funding = snapshot
    panel, cfg, tp, part = strategy(panel, cfg, breadth, funding, name)
    panel = replace(panel, high=panel.high.copy())
    pc = rotation.Precomp(panel, cfg)
    execute = limit_exit(rotation.decide_day, tp, part) if tp else rotation.decide_day
    if last < start or start not in panel.open.index or last not in panel.open.index:
        raise ValueError("Incomplete observation window")
    state = rotation.RotState()
    cash = peak = cfg.initial
    dd = 0.
    units, flows = {}, {}
    closed, fills, daily = [], [], []
    for day in pd.date_range(start, last, freq=DAY):
        quotes = panel.open.loc[day].copy()
        # Identify targets with a disposable copy. No positions or state change here.
        preview, _ = rotation.decide_day(pc, cfg, day, quotes, cash, units, copy.deepcopy(state))
        names = set(units) | {a["sym"] for a in preview}
        bars = {}
        length = 96
        for symbol in sorted(names):
            data = source.get(symbol, day)
            length = len(data)
            quotes[symbol] = data[1, 0]
            panel.high.at[day, symbol] = data[1:, 1].max()
            # path_for_day uses a full-day vector. Only the observed prefix is scored.
            bars[symbol, day] = np.pad(data, ((0, 96-length), (0, 0)), mode="edge")
        orders, info = execute(pc, cfg, day, quotes, cash, units, state)
        marks, _, _ = path_for_day(day, cash, units, orders, bars, 1, cfg.cost)
        marks = marks[:length]
        peaks = np.maximum.accumulate(np.r_[peak, marks])
        peak = peaks[-1]
        dd = min(dd, (marks/peaks[1:] - 1).min())
        for order in orders:
            s, q, price = order["sym"], order["qty"], order["price"]
            delta = -q*price-abs(q)*price*cfg.cost
            cash += delta
            flows[s] = flows.get(s, 0.) + delta
            units[s] = units.get(s, 0.) + q
            if units[s] <= 1e-12:
                closed.append(flows.pop(s))
                del units[s]
            slot = 1
            if order["reason"] == "LIMIT":
                slot += int(np.flatnonzero(bars[s, day][1:length, 1] >= price*1.001)[0])
            fills.append({**order, "bar": str(day+slot*BAR), "fee_and_slippage": abs(q)*price*cfg.cost})
        price = {s: bars[s, day][length-1, 3] for s in units}
        equity = cash + sum(q*price[s] for s, q in units.items())
        if abs(marks[-1]-equity) > 1e-6 or cash < -1e-6:
            raise ArithmeticError("Paper ledger mismatch")
        if length == 96:
            rotation.update_peaks(state, units, pd.Series(price, dtype=float))
        daily.append(dict(day=str(day.date()), on=info["regime_on"], orders=len(orders), equity=equity))
    return dict(model=name, cash=cash, equity=equity, net=equity-cfg.initial, holdings=units,
                closed=len(closed), wins=sum(v>0 for v in closed),
                win_pct=100*sum(v>0 for v in closed)/len(closed) if closed else None,
                drawdown_pct=-100*dd, daily=daily, fills=fills)


def run(root, now, warmup=False, cached=False):
    cutoff = now.floor("15min")
    today = cutoff.floor("D")
    start = pd.Timestamp("2026-12-10", tz="UTC") if warmup else START
    end = START if warmup else END
    if cutoff < start+2*BAR or today > end+DAY:
        raise ValueError("Outside observation window")
    last = min(today if cutoff >= today+2*BAR else today-DAY, end-DAY)
    snapshot = get_snapshot(root/"raw", today, not cached)
    panel, _, breadth, funding = snapshot
    if funding.loc[start:last].isna().any() or breadth.loc[start:last].isna().any():
        raise ValueError("Missing prior funding or market breadth")
    source = Bars(min(cutoff, end), root/"bars")
    series = {}
    for name in ("vt20", "five28"):
        series[name] = book(snapshot, name, start, last, source)
    btc = panel.close.BTC.loc[:last].shift(1)
    report = dict(start=str(start.date()), through=str(min(cutoff,end)), last_decision=str(last.date()),
                  warmup=warmup, btc_close=btc.iloc[-1], btc_sma200=btc.rolling(200).mean().iloc[-1],
                  breadth=breadth.at[last], funding=funding.at[last], ledgers=series)
    path = root / ("warmup.json" if warmup else f"paper-{cutoff.date()}.json")
    payload = json.dumps(report, indent=2, allow_nan=False, default=float)
    temp = path.with_suffix(".tmp")
    temp.write_text(payload)
    temp.replace(path)
    return report


if __name__ == "__main__":
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument("out", type=Path)
    cli.add_argument("--warmup", action="store_true")
    cli.add_argument("--cached", action="store_true")
    args = cli.parse_args()
    result = run(args.out, pd.Timestamp.now(tz="UTC"), args.warmup, args.cached)
    for book_result in result["ledgers"].values():
        del book_result["daily"], book_result["fills"]
    print(json.dumps(result, indent=2, allow_nan=False, default=float))
