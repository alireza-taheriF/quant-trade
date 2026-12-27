import pandas as pd, numpy as np, sys, json
from pathlib import Path

out = Path(sys.argv[1])
d = pd.read_csv(out / "scores.csv.gz", index_col=0, parse_dates=True)
tr = pd.read_csv(out / "whole_deals.csv", parse_dates=["buy", "sell"])
checks = []
for s in ("BTC", "ETH", "SOL"):

    def get(label):
        a, b = zip(*json.loads((out / (s + label + ".json")).read_text()))
        return pd.Series(
            b, index=pd.to_datetime(a, unit="ms", utc=True) + pd.Timedelta(hours=1)
        )

    z = d[d.symbol == s]
    p = get("Net probability").reindex(z.index) / 100
    buy = get("Buy")
    sell = get("Sell")
    cutoff = z.index.max() - pd.Timedelta(hours=6)
    err = (z.prob - p).abs()
    sig = tr[tr.symbol == s]
    b = buy[buy & (buy.index <= cutoff)].index
    f = sell[sell & (sell.index <= z.index.max())].index
    checks.append(
        dict(
            symbol=s,
            points=len(z),
            missing=int(p.isna().sum()),
            max_err=err.max(),
            mae=err.mean(),
            buys=len(b),
            buy_diff=len(b.symmetric_difference(pd.DatetimeIndex(sig.buy))),
            sell_diff=len(f.symmetric_difference(pd.DatetimeIndex(sig.sell))),
        )
    )
print(checks)
pd.DataFrame(checks).to_csv(out / "pine_parity.csv", index=False)
assert all(r["missing"] == r["buy_diff"] == r["sell_diff"] == 0 for r in checks)
