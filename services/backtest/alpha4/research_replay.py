"""Offline intraday audit of research_balance. UTC 15-minute spot bars only."""
import argparse
from pathlib import Path
from types import SimpleNamespace
from dataclasses import replace
from unittest.mock import patch

import numpy as np
import pandas as pd

from alpha4 import rotation
from alpha4.research70 import limit_exit, load_snapshot
from alpha4.research_balance import strategy


def read_bars(source):
    """Compressed CSV fields: symbol, time (UTC ms), open, high, low, close."""
    frame = pd.read_csv(source, dtype={"symbol": str})
    times = pd.to_datetime(frame.time, utc=True, unit="ms")
    frame["day"] = times.dt.floor("D")
    frame["slot"] = times.dt.hour * 4 + times.dt.minute // 15
    frame.sort_values(["symbol", "time"], inplace=True)
    if (frame.time % 900000 != 0).any() or frame.duplicated(["symbol", "time"]).any():
        raise ValueError("Expected unique aligned 15-minute candles")
    cols = ["open", "high", "low", "close"]
    # A missing bar cannot trigger an order. Carry the previous mark for valuation.
    return {(sym, day): group.set_index("slot")[cols].reindex(range(96)).to_numpy()
            for (sym, day), group in frame.groupby(["symbol", "day"], sort=False)}


def path_for_day(day, cash, units, orders, bars, slot, cost):
    """Mark held positions, then apply orders starting at their actual fill slots."""
    values = np.full(96, float(cash))
    lows = values.copy()
    gaps = 0
    for symbol in set(units) | {a["sym"] for a in orders}:
        op, hi, lo, close = bars[symbol, day].T
        gaps += int(np.isnan(close).sum())
        if np.isnan(close).any():
            close = pd.Series(close).ffill(limit=18).to_numpy()
            lo = np.where(np.isnan(lo), close, lo)
        if not np.isfinite(close).all():
            raise ValueError(f"Missing marks for {symbol} on {day}")
        qty = units.get(symbol, 0.)
        values += qty * close
        lows += qty * lo
        for order in orders:
            if order["sym"] != symbol:
                continue
            limit = order["reason"] == "LIMIT"
            j = slot
            if limit:
                j += int(np.flatnonzero(hi[slot:] >= order["price"] * 1.001)[0])
            elif order["price"] != op[slot]:
                raise ValueError("Execution price does not match the bar")
            q = order["qty"]
            paid = order["price"] * (q + abs(q) * cost)
            values[j:] += q * close[j:] - paid
            # Conservative stress scenario: all lows coincide before any limit fill.
            after = j + int(limit)
            lows[after:] += q * lo[after:] - paid
    return values, lows, gaps


def replay(snapshot, bars, variant, slot, cost=.0015):
    panel, cfg, breadth, funding = snapshot
    panel, cfg, target, fraction = strategy(panel, cfg, breadth, funding, variant)
    cfg = replace(cfg, slippage=cost - cfg.fee)
    if not 0 <= slot < 96 or cost < cfg.fee:
        raise ValueError("Invalid slot or cost")
    daily = rotation.decide_day
    execute = limit_exit(daily, target, fraction) if target else daily
    paths = []
    # Only replace order prices and post-order highs. Indicators keep complete days.
    opens, highs = panel.open.copy(), panel.high.copy()
    for (symbol, day), data in bars.items():
        if symbol in opens.columns and day in opens.index:
            opens.at[day, symbol] = data[slot, 0]
            valid = data[slot:, 1]
            highs.at[day, symbol] = np.nanmax(valid) if np.isfinite(valid).any() else np.nan

    def step(pc, config, day, prices, cash, units, state):
        quotes = opens.loc[day].fillna(prices)
        # pc is already precomputed. Use a separate view for order simulation.
        view = SimpleNamespace(**(vars(pc) | {"p": replace(panel, high=highs)}))
        orders, info = execute(view, config, day, quotes, cash, units, state)
        paths.append(path_for_day(day, cash, units, orders, bars, slot, cost))
        return orders, info

    with patch.object(rotation, "decide_day", step):
        result = rotation.simulate(panel, cfg, "2021-01-01", "2026-12-10")
    equity = result["equity"]
    marks = np.concatenate([row[0] for row in paths])
    lows = np.concatenate([row[1] for row in paths])
    if not np.allclose(marks[95::96][:-1], equity.iloc[:-1], atol=1e-5, rtol=1e-8):
        raise ArithmeticError("Daily and intraday equity disagree")
    marks[-1] = equity.iloc[-1]  # final forced liquidation, if any
    if abs(result["trades"].pnl.sum() - (marks[-1] - cfg.initial)) > .01:
        raise ArithmeticError("Ledger discrepancy")
    peaks = np.maximum.accumulate(np.r_[cfg.initial, marks])
    dd = marks / peaks[1:] - 1
    hourly = marks[3::4]
    hourly_dd = hourly / np.maximum.accumulate(np.r_[cfg.initial, hourly])[1:] - 1
    metrics = result["metrics"]
    return dict(variant=variant, minutes=15*slot, gaps=sum(row[2] for row in paths),
                **{k: metrics[k] for k in ("cost_per_side", "trades", "win_rate_pct", "net_pnl", "max_dd_pct")},
                hourly_dd=round(100*hourly_dd.min(), 3), quarter_dd=round(100*dd.min(), 3),
                low_stress_pct=round(100*(lows / peaks[:-1] - 1).min(), 3))


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("snapshot", type=Path)
    parser.add_argument("bars", type=Path)
    parser.add_argument("output", type=Path)
    args = parser.parse_args()
    data = load_snapshot(args.snapshot)
    bars = read_bars(args.bars)
    rows = []
    for variant in ["five28", "five", "vt20"]:
        for slot in [0, 1, 4]:
            for cost in [.0015, .003]:
                rows.append(replay(data, bars, variant, slot, cost))
                print(rows[-1], flush=True)
    pd.DataFrame(rows).to_csv(args.output, index=False)
