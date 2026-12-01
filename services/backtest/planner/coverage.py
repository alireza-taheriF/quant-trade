"""آیا «با این حد اطمینان سرمایه این‌قدر می‌شود» درست بود؟

توزیع بازده h روزه ربات روند فقط از پنجره‌هایی ساخته می‌شود که قبل از ۲۰۲۴ تمام شده‌اند؛ سپس
پنجره‌های ۲۰۲۴–۲۰۲۵ با آن مقایسه می‌شوند: چند درصدشان داخل بازه ۱۰ تا ۹۰٪ افتادند (باید ~۸۰٪ باشد)،
احتمال زیان پیش‌بینی‌شده در برابر واقعی، و احتمال رسیدن به +X٪ در طول افق.
"""
import json
import sys
from pathlib import Path

import numpy as np
import pandas as pd

sys.path.insert(0, str(Path(__file__).resolve().parents[3] / "services" / "quant-engine"))
from engine.trend import trend_weights_history  # noqa: E402
from research import strategies as S  # noqa: E402
from research.daily import backtest, build_daily  # noqa: E402

dd = build_daily()
jb, je = dd.symbols.index("BTC"), dd.symbols.index("ETH")


def curve(W):
    return backtest(dd, W, "2020-08-01", "2026-11-01")["curve"]


Ws = np.zeros_like(dd.close)
w = trend_weights_history(dd.close[:, jb], dd.close[:, je])
Ws[:, jb], Ws[:, je] = w[:, 0], w[:, 1]
ens = lambda sym: sum(S.btc_trend(dd, L, allow_short=True, sym=sym) for L in (50, 100, 150, 200)) / 4  # noqa: E731
Wf = S.vol_target(dd, (ens("BTC") + ens("ETH")) / 2, target=0.8, max_lev=4)
CURVES = {"shipped (vt40%, lev≤2)": curve(Ws), "chosen with data ≤2023 (vt80%, lev≤4)": curve(Wf)}
CUT = pd.Timestamp("2024-01-01", tz="UTC")
END = pd.Timestamp("2026-01-01", tz="UTC")


def windows(eq: pd.Series, h: int, a: pd.Timestamp, b: pd.Timestamp):
    """پنجره‌هایی که بین a و b شروع و تمام می‌شوند: (بازده پایان، بیشترین بازده درون پنجره)."""
    v = eq.to_numpy()
    t = eq.index
    out = []
    for i in range(len(v) - h):
        if t[i] < a or t[i + h] >= b:
            continue
        path = v[i : i + h + 1] / v[i] - 1
        out.append((path[-1], path.max()))
    return np.array(out)


def main() -> None:
    res = {}
    for name, eq in CURVES.items():
        for h in (7, 30, 90):
            tr = windows(eq, h, pd.Timestamp("2021-01-01", tz="UTC"), CUT)
            te = windows(eq, h, CUT, END)
            q = np.quantile(tr[:, 0], [0.05, 0.1, 0.5, 0.9, 0.95])
            row = {
                "pred_p10_p50_p90_pct": [round(x * 100, 1) for x in q[[1, 2, 3]]],
                "coverage_10_90": round(float(((te[:, 0] >= q[1]) & (te[:, 0] <= q[3])).mean()), 3),
                "coverage_5_95": round(float(((te[:, 0] >= q[0]) & (te[:, 0] <= q[4])).mean()), 3),
                "pred_p_loss": round(float((tr[:, 0] < 0).mean()), 3),
                "real_p_loss": round(float((te[:, 0] < 0).mean()), 3),
                "real_median_pct": round(float(np.median(te[:, 0]) * 100), 1),
            }
            for x in (0.05, 0.10, 0.20):
                row[f"pred_reach_{int(x * 100)}"] = round(float((tr[:, 1] >= x).mean()), 3)
                row[f"real_reach_{int(x * 100)}"] = round(float((te[:, 1] >= x).mean()), 3)
            res[f"{name} | {h}d"] = row
            print(f"{name:40s} {h:3d}d", row)
    for name, eq in CURVES.items():
        print(name, {y: round(float(10000 * eq[str(y)].iloc[-1] / eq[eq.index < pd.Timestamp(f'{y}-01-01', tz='UTC')].iloc[-1])) for y in (2024, 2025)})
    Path("reports/trend_coverage_2024_2025.json").write_text(json.dumps(res, ensure_ascii=False, indent=1), encoding="utf-8")


if __name__ == "__main__":
    main()
