"""Walk-Forward برای خانواده نهایی: هر سال، مجموعه بازه‌ها و هدف نوسان فقط با سال‌های قبل انتخاب می‌شود."""
import itertools
import numpy as np, pandas as pd
from research.daily import build_daily, backtest
from research import strategies as S

dd = build_daily()
SETS = {"50-200": (50, 100, 150, 200), "20-200": (20, 50, 100, 200), "30-250": (30, 60, 120, 250), "wide": (20, 40, 60, 80, 100, 120, 150, 200, 250)}
VTS = (None, 0.3, 0.4, 0.6, 0.8)


def ens(sym, Ls):
    return sum(S.btc_trend(dd, L, allow_short=True, sym=sym) for L in Ls) / len(Ls)


def weights(setname, vt):
    W = (ens("BTC", SETS[setname]) + ens("ETH", SETS[setname])) / 2
    return W if vt is None else S.vol_target(dd, W, target=vt, max_lev=4)


def period(y):
    return f"{y}-01-01", (f"{y + 1}-01-01" if y < 2026 else "2026-11-01")


grid = {(s, v): weights(s, v) for s, v in itertools.product(SETS, VTS)}
finals = {k: {y: backtest(dd, W, *period(y))["final"] for y in range(2020, 2027)} for k, W in grid.items()}
# ۲۰۲۰ فقط از ماه هفتم کامل است (۲۰۰ روز گرم شدن میانگین)
finals = {k: {**v, 2020: backtest(dd, grid[k], "2020-07-20", "2021-01-01")["final"]} for k, v in finals.items()}

res, picks = {}, {}
for Y in range(2021, 2027):
    prior = [y for y in range(2020, Y)]
    best = max(grid, key=lambda k: (min(finals[k][y] for y in prior), np.mean([finals[k][y] for y in prior])))
    picks[Y] = best
    res[Y] = round(finals[best][Y])
print("walk-forward picks:", picks)
print("walk-forward result per year:", res, " worst:", min(res.values()))
print("fixed 50-200 vt0.4:", {y: round(finals[("50-200", 0.4)][y]) for y in range(2021, 2027)})
