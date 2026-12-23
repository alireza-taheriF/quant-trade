"""Offline comparisons of VT20, research70 and a five-symbol alternative.

Run from services/backtest. The input directory is made by alpha4.research70_data.
All dates are UTC. End is exclusive. No database or execution connections.
"""
import argparse
from dataclasses import replace
from pathlib import Path

import pandas as pd

from alpha4.research70 import gate, load_snapshot, simulate


def strategy(panel, cfg, breadth, funding, variant):
    if variant == "vt20":
        return panel, cfg, None, 1.
    mask = gate(panel.regime, breadth, funding)
    filtered = replace(panel, regime=mask)
    if variant == "research70":
        return filtered, cfg, .03, .90
    if variant in ("five", "five28"):
        # The cap applies to target weights before portfolio volatility scaling.
        adjusted = replace(cfg, top_k=5, cap_mult=1.25, rebalance=6, target_vol=.30)
        if variant == "five28":
            return filtered, replace(adjusted, target_vol=.28), .05, .85
        return filtered, adjusted, .04, .90
    raise ValueError(variant)


def compare(snapshot, output, starts, costs, end="2026-12-10"):
    panel, cfg, breadth, funding = load_snapshot(snapshot)
    output.mkdir(parents=True, exist_ok=True)
    rows = []
    for variant in ("vt20", "research70", "five", "five28"):
        market, config, target, fraction = strategy(panel, cfg, breadth, funding, variant)
        for start in starts:
            for cost in costs:
                if cost < cfg.fee:
                    raise ValueError("Total cost must cover the configured fee")
                result = simulate(market, replace(config, slippage=cost - cfg.fee),
                                  start, end, target, fraction)
                tag = f"{variant}_{start}_{cost}"
                trades = result["trades"]
                equity = result["equity"]
                if equity.empty:
                    raise ValueError("No candles for requested dates")
                trades.to_csv(output / f"{tag}_trades.csv", index=False)
                equity.rename("equity").to_csv(output / f"{tag}_equity.csv", index_label="day")
                wins = int((trades.pnl > 0).sum()) if len(trades) else 0
                metrics = result["metrics"]
                rows.append(dict(variant=variant, start=start, end_exclusive=end, wins=wins,
                                 **{k: metrics.get(k) for k in (
                                     "cost_per_side", "trades", "win_rate_pct", "net_pnl",
                                     "max_dd_pct", "sharpe_daily_ann", "profit_factor")}))
    table = pd.DataFrame(rows)
    table.to_csv(output / "summary.csv", index=False)
    return table


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("snapshot", type=Path)
    parser.add_argument("output", type=Path)
    parser.add_argument("--starts", nargs="+", default=["2021-01-01", "2022-01-01", "2024-01-01", "2025-01-01"])
    parser.add_argument("--costs", nargs="+", type=float, default=[.0015, .003])
    parser.add_argument("--end", default="2026-12-10")
    args = parser.parse_args()
    print(compare(args.snapshot, args.output, args.starts, args.costs, args.end).to_string(index=False))
