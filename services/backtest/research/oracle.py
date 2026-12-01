import numpy as np, pandas as pd
m = pd.read_pickle("reports/menu_returns.pkl")
YEARS = [str(y) for y in range(2021, 2027)]

def yearly(r: pd.Series, lev=1.0):
    return {y: 10_000 * float(np.prod(1 + np.clip(lev * r[y].to_numpy(), -0.99, None))) for y in YEARS}

rows = []
for c in m.columns:
    for lev in (1.0, 2.0, 3.0):
        yr = yearly(m[c], lev)
        rows.append({"cfg": c, "lev": lev, **{y: round(v) for y, v in yr.items()}, "worst": round(min(yr.values()))})
t = pd.DataFrame(rows)
print("== best configs by worst year (every year starts from $10,000) ==")
print(t.sort_values("worst", ascending=False).head(12).to_string(index=False))
print("\n== ORACLE (cheating: best config chosen AFTER seeing each year) ==")
for lev in (1.0, 2.0, 3.0):
    sub = t[t.lev == lev]
    best = {y: (sub.loc[sub[y].idxmax(), "cfg"], sub[y].max()) for y in YEARS}
    print(f"lev {lev}:", {y: f"{v[1]} ({v[0]})" for y, v in best.items()})
