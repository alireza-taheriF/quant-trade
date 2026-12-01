"""دور دوم: انتخاب مقاوم روی سه دوره جدا (۲۰۲۲H2، ۲۰۲۳، ۲۰۲۴).

معیار انتخاب: بیشترین «بدترین شارپ» بین سه دوره؛ یعنی تنظیمی که در هیچ رژیمی
(خرسی، بازگشت، گاوی) خراب نشود، نه تنظیمی که میانگینش بهتر است. داده ۲۰۲۵ به بعد
در این مرحله بارگذاری نمی‌شود.
"""
from __future__ import annotations

import itertools
import sys
from dataclasses import replace

import pandas as pd

from wf.data import build_panel
from wf.report import perf, trade_stats
from wf.simulate import Config, evaluate_signals, simulate

FOLDS = [("2022-07-01", "2023-01-01"), ("2023-01-01", "2024-01-01"), ("2024-01-01", "2025-01-01")]


def main() -> None:
    panel = build_panel("2022-01", "2024-12")
    sig = evaluate_signals(panel, Config(), pd.Timestamp("2021-06-01", tz="UTC"), pd.Timestamp("2025-01-01", tz="UTC"))
    base = Config(name="v1")
    grid = []
    for flip, ts, filt, rf in itertools.product((True, False), (30, 60), ("raw65", "cal50", "cal55", "none"), (False, True)):
        c = replace(base, flip_exit=flip, time_stop_bars=ts, regime_filter=rf)
        if filt == "none":
            c = replace(c, min_conf=0.0)
        elif filt.startswith("cal"):
            c = replace(c, calibrated=True, p_min=int(filt[3:]) / 100)
        grid.append(replace(c, name=f"flip{int(flip)}_ts{ts}_{filt}_rf{int(rf)}"))
    rows = []
    for c in grid:
        row = {"config": c.name}
        for k, (a, b) in enumerate(FOLDS, 1):
            r = simulate(panel, c, a, b, signals=sig if c.calibrated else None)
            pf, ts = perf(r["equity"], c.initial), trade_stats(r["trades"])
            row[f"f{k}_ret"] = pf["return_pct"]
            row[f"f{k}_dd"] = pf["max_dd_pct"]
            row[f"f{k}_sharpe"] = pf["sharpe"]
            row[f"f{k}_trades"] = ts.get("trades", 0)
        row["min_sharpe"] = min(row[f"f{k}_sharpe"] for k in (1, 2, 3))
        row["mean_sharpe"] = sum(row[f"f{k}_sharpe"] for k in (1, 2, 3)) / 3
        row["worst_dd"] = min(row[f"f{k}_dd"] for k in (1, 2, 3))
        rows.append(row)
        print(c.name, {k: round(v, 2) for k, v in row.items() if k != "config"}, flush=True)
    df = pd.DataFrame(rows).sort_values("min_sharpe", ascending=False)
    df.to_csv("reports/robust_grid.csv", index=False)
    print(df.head(10).round(2).to_string())


if __name__ == "__main__":
    sys.exit(main())
