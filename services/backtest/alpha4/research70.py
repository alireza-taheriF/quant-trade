"""Offline VT20 research. Run as python -m alpha4.research70 SNAPSHOT_DIR."""
import argparse
import json
from dataclasses import replace
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import patch

import pandas as pd

from alpha3.data import daily_universe
from alpha3.regime import regime_daily
from alpha4 import rotation as rot


def funding_average(rows, dates):
    """BTCUSDT 8-hour observations. Require three complete prior UTC days."""
    frame = pd.DataFrame(rows).drop_duplicates("fundingTime")
    frame.index = pd.to_datetime(frame.fundingTime, unit="ms", utc=True)
    daily = frame.fundingRate.astype(float).resample("D")
    total = daily.sum().where(daily.count() == 3)
    return total.reindex(dates).rolling(3).mean().shift(1)


def gate(regime, breadth, funding, threshold=.70):
    """Inputs aligned to decision day. Start history before the first cycle."""
    if not regime.index.is_monotonic_increasing or not regime.index.is_unique:
        raise ValueError("Expected sorted unique dates")
    passes = (breadth.reindex(regime.index) >= threshold) & (funding.reindex(regime.index) <= .00045)
    cycle = regime.ne(regime.shift()).cumsum()
    return regime & passes.fillna(False).groupby(cycle).transform("first")


def load_snapshot(root):
    spec = json.loads(Path(__file__).with_name("paper_vt20.json").read_text())["strategy"]
    data = {}
    for symbol in spec["symbols_frozen"]:
        rows = json.loads((root / "data" / f"{symbol}.json").read_text())
        frame = pd.DataFrame(rows).astype(float)
        frame.index = pd.to_datetime(frame[0], unit="ms", utc=True)
        frame = frame[~frame.index.duplicated(keep="last")].sort_index().loc[:"2026-12-09"]
        data[symbol] = frame.rename(columns={1: "open", 2: "high", 3: "low", 4: "close", 7: "quote_volume"})
    universe = daily_universe(data)
    market = SimpleNamespace(d1=data, universe=universe, btc="BTC")
    panel = rot.build_panel(market, spec["regime_confirm_days"])
    breadth = regime_daily(data, universe)["breadth"]
    funding = funding_average(json.loads((root / "funding.json").read_text()), universe.index)
    return panel, rot.RotConfig(initial=1000, **spec["config"]), breadth, funding


def limit_exit(decide, target, fraction=1.):
    """Place a sell limit after open orders. No reuse of proceeds until tomorrow."""
    if not 0 < fraction <= 1 or target <= 0:
        raise ValueError("Invalid sell fraction or target")
    basis = {}
    taken = set()

    def step(pc, cfg, day, prices, cash, units, state):
        orders, info = decide(pc, cfg, day, prices, cash, units, state)
        held = units.copy()
        for order in orders:
            symbol, qty = order["sym"], order["qty"]
            old = held.get(symbol, 0.)
            if qty > 0:
                basis[symbol] = (old * basis.get(symbol, 0.) + qty * order["price"]) / (old + qty)
            held[symbol] = old + qty
            if held[symbol] <= 1e-12:
                del held[symbol]
                basis.pop(symbol, None)
                taken.discard(symbol)
        for symbol, qty in held.items():
            limit = basis[symbol] * (1 + target)
            # Require trading through the limit by 10 bp. Fill at limit, pay normal costs.
            if symbol not in taken and pc.p.high.at[day, symbol] >= limit * 1.001:
                orders.append(dict(sym=symbol, qty=-qty * fraction, price=limit, reason="LIMIT"))
                if fraction == 1:
                    state.peak.pop(symbol, None)
                    del basis[symbol]
                else:
                    taken.add(symbol)
        return orders, info
    return step


def simulate(panel, cfg, start, end, target=None, fraction=1.):
    # Only in this single-threaded offline process. Restore even on error.
    step = limit_exit(rot.decide_day, target, fraction) if target else rot.decide_day
    with patch.object(rot, "decide_day", step):
        result = rot.simulate(panel, cfg, start, end)
    trades = result["trades"]
    if len(trades) and abs(trades.pnl.sum() - result["metrics"]["net_pnl"]) > .01:
        raise ArithmeticError("Ledger discrepancy")
    return result


def run(root, start, end, cost):
    panel, cfg, breadth, funding = load_snapshot(root)
    cfg = replace(cfg, slippage=cost - cfg.fee)
    for name, level in [("base", None), ("candidate", .70), ("wide", .75)]:
        mask = panel.regime if level is None else gate(panel.regime, breadth, funding, level)
        configs = [(t, 1.) for t in [None, .02, .04, .06, .08, .12]]
        if level is not None:
            configs.append((.03, .90))
            configs.extend((t, f) for t in (.04, .08) for f in (.5, .7, .85, .90))
        for target, fraction in configs:
            result = simulate(replace(panel, regime=mask), cfg, start, end, target, fraction)
            m = result["metrics"]
            yield dict(strategy=name, limit=target or 0, fraction=fraction, start=start, end_exclusive=end,
                       **{k: m.get(k) for k in ("cost_per_side", "trades", "win_rate_pct", "net_pnl",
                                               "max_dd_pct", "sharpe_daily_ann", "profit_factor")})


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("snapshot", type=Path)
    parser.add_argument("--start", default="2021-01-01")
    parser.add_argument("--end", default="2026-12-10")
    parser.add_argument("--cost", type=float, default=.0015)
    args = parser.parse_args()
    print(pd.DataFrame(run(args.snapshot, args.start, args.end, args.cost)).to_csv(index=False), end="")
