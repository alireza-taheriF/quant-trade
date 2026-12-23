"""Fixed-rule stress tests for VT20 versus five28. No live execution."""
import argparse
from dataclasses import replace
from pathlib import Path

import numpy as np
import pandas as pd

from alpha4.research70 import load_snapshot, simulate
from alpha4.research_balance import strategy
from alpha4.research_replay import read_bars, replay


def backtest(snapshot, name, excluded=()):
    panel, cfg, target, fraction = strategy(*snapshot, name)
    # Keep the original breadth and regime. Exclusions affect portfolio selection only.
    eligible = panel.universe.copy()
    for symbol in excluded:
        eligible[symbol] = False
    return simulate(replace(panel, universe=eligible), cfg, "2021-01-01", "2026-12-10", target, fraction)


def robustness(snapshot, output):
    baseline = {n: backtest(snapshot, n) for n in ("vt20", "five28")}
    by_symbol = pd.DataFrame({n: z["trades"].groupby("sym").pnl.sum()
                              for n, z in baseline.items()}).fillna(0).sort_values("five28", ascending=False)
    by_symbol.to_csv(output/"symbols.csv")
    top = list(by_symbol.index[:3])
    cases = [[], *[[s] for s in top], top, ["BTC", "ETH"], list(by_symbol.vt20.nlargest(3).index)]
    results = []
    for case in cases:
        for name in baseline:
            run = backtest(snapshot, name, case) if case else baseline[name]
            m = run["metrics"]
            results.append(dict(excluded="+".join(case) or "none", strategy=name,
                                **{k: m[k] for k in ("trades", "win_rate_pct", "net_pnl", "max_dd_pct", "profit_factor")}))
    pd.DataFrame(results).to_csv(output/"exclusions.csv", index=False)

    # Paired blocks, one regime with subsequent cash days per block.
    eq = pd.DataFrame({n: z["equity"] for n, z in baseline.items()})
    active = snapshot[0].regime.loc[eq.index]
    blocks = (active & ~active.shift(fill_value=False)).cumsum()
    ratios = eq.div(eq.shift(fill_value=1000)).groupby(blocks).prod()
    stats = pd.DataFrame({"first": eq.index.to_series().groupby(blocks).first(), **dict(ratios)})
    for n, z in baseline.items():
        tr = z["trades"]
        group = pd.to_datetime(tr.entry_time).map(blocks)
        stats[n+"_wins"] = tr.pnl.gt(0).groupby(group).sum()
        stats[n+"_count"] = tr.pnl.groupby(group).size()
    stats = stats.fillna(0)
    stats["delta_without_block"] = 1000 * (ratios.five28.prod()/ratios.five28 - ratios.vt20.prod()/ratios.vt20)
    stats.to_csv(output/"cycles.csv")
    indexes = np.random.default_rng(42).integers(0, len(stats), (20000, len(stats)))
    def sampled(k, op):
        return op(stats[k].to_numpy()[indexes], axis=1)
    diff = 1000 * (sampled("five28", np.prod) - sampled("vt20", np.prod))
    win = 100 * sampled("five28_wins", np.sum) / sampled("five28_count", np.sum)
    pd.DataFrame({"delta_usd": diff, "win_pct": win}).quantile([.025,.5,.975]).to_csv(output/"bootstrap.csv")
    print("Paired resamples with higher net profit", np.mean(diff > 0),
          "and win rate over 70%", np.mean((diff > 0) & (win > 70)), flush=True)


if __name__ == "__main__":
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument("snapshot", type=Path)
    cli.add_argument("out", type=Path)
    cli.add_argument("--bars", type=Path)
    args = cli.parse_args()
    args.out.mkdir(exist_ok=True, parents=True)
    data = load_snapshot(args.snapshot)
    robustness(data, args.out)
    if args.bars:
        bars = read_bars(args.bars)
        cases = []
        for slot in [0, 1, 2, 3, 4, 6, 8]:
            for cost in [.0015, .003]:
                for variant in ["vt20", "five28"]:
                    cases.append(replay(data, bars, variant, slot, cost))
                pd.DataFrame(cases).to_csv(args.out/"timing.csv", index=False)
