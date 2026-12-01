"""خروجی صفحه «برنامه سرمایه»: وزن امروز ربات روند، توزیع سرمایه در افق‌های ۷/۳۰/۹۰ روز،
احتمال و زمان رسیدن به هدف، و نتیجه آزمون‌های ۲۰۲۴–۲۰۲۵. → apps/web/lib/planner.json"""
import json
from pathlib import Path

import numpy as np
import pandas as pd

from planner.coverage import CURVES, dd, jb, je, windows
from engine.trend import trend_allocation

ROOT = Path(__file__).resolve().parents[3]
eq = CURVES["shipped (vt40%, lev≤2)"]
start, end = pd.Timestamp("2021-01-01", tz="UTC"), pd.Timestamp("2026-11-01", tz="UTC")


def first_passage(eq, h, x):
    v, t = eq.to_numpy(), eq.index
    days = []
    for i in range(len(v) - h):
        if t[i] < start:
            continue
        path = v[i + 1 : i + h + 1] / v[i] - 1
        hit = np.where(path >= x)[0]
        days.append(hit[0] + 1 if len(hit) else np.nan)
    d = np.array(days, dtype=float)
    return float(np.isfinite(d).mean()), float(np.nanmedian(d)) if np.isfinite(d).any() else None


horizons = {}
for h in (7, 30, 90):
    w = windows(eq, h, start, end)
    qs = [0.05, 0.1, 0.25, 0.5, 0.75, 0.9, 0.95]
    horizons[h] = {
        "n_windows": int(len(w)),
        "quantiles": {f"p{int(q * 100)}": round(float(np.quantile(w[:, 0], q)), 4) for q in qs},
        "p_loss": round(float((w[:, 0] < 0).mean()), 3),
        "targets": [],
    }
    for x in (0.05, 0.10, 0.20, 0.50):
        p, med = first_passage(eq, h, x)
        horizons[h]["targets"].append({"gain": x, "prob": round(p, 3), "median_days": med})

close_b, close_e = dd.close[:, jb], dd.close[:, je]
alloc = trend_allocation(close_b, close_e)
cov = json.loads(Path("reports/trend_coverage_2024_2025.json").read_text())
ptest = json.loads(Path("reports/planner_test_2024_2025.json").read_text())
out = {
    "as_of": str(dd.days[-1].date()),
    "prices": {"BTC": round(float(close_b[-1]), 2), "ETH": round(float(close_e[-1]), 2)},
    "allocation": alloc,
    "history_window": [str(start.date()), "2026-10-31"],
    "horizons": horizons,
    "test_2024_2025": {
        "trend_forecast": {k.split(" | ")[1]: v for k, v in cov.items() if k.startswith("shipped")},
        "trend_frozen_2023_years": {"2024": 13314, "2025": 11798},
        "coin_planner": {f"H{H}": {y: round(ptest[f"H{H}_{y}"]["final"]) for y in ("2024", "2025")} for H in (1, 3, 7)},
        "coin_planner_auc": {"H1": 0.507, "H3": 0.486, "H7": 0.498},
        "coin_planner_pred_vs_real_win": {f"H{H}": [ptest[f"H{H}_2024_2025"]["predicted_q"], ptest[f"H{H}_2024_2025"]["realized_win_given_resolved"]] for H in (1, 3, 7)},
    },
}
(ROOT / "apps" / "web" / "lib" / "planner.json").write_text(json.dumps(out, ensure_ascii=False, indent=1, default=float), encoding="utf-8")
print(json.dumps({k: out[k] for k in ("as_of", "prices", "allocation")}, ensure_ascii=False, indent=1))
print(json.dumps(horizons[30], indent=1))
