"""نمای کلی: هر خانواده با چند پارامتر، بازده هر سال جدا از ۱۰٬۰۰۰ دلار."""
import sys
import numpy as np
import pandas as pd
from research.daily import build_daily, backtest, years
from research import strategies as S

dd = build_daily()
Y = years(dd)
btc = np.zeros_like(dd.close); btc[:, dd.symbols.index("BTC")] = 1.0
cands = {
    "BTC_hold": btc,
    "btc_trend50": S.btc_trend(dd, 50),
    "btc_trend50_short": S.btc_trend(dd, 50, allow_short=True),
    "btc_trend20": S.btc_trend(dd, 20),
    "tsmom30": S.tsmom(dd, 30),
    "tsmom60": S.tsmom(dd, 60),
    "tsmom14": S.tsmom(dd, 14),
    "tsmom30_long": S.tsmom(dd, 30, allow_short=False),
    "xsmom30_k5": S.xsmom(dd, 30, 5),
    "xsmom7_k5": S.xsmom(dd, 7, 5),
    "xsmom60_k8": S.xsmom(dd, 60, 8),
    "carry_k5": S.carry(dd, 5),
    "carry_k8": S.carry(dd, 8),
}
rows = []
for name, W in cands.items():
    row = {"strategy": name}
    for a, b in Y:
        r = backtest(dd, W, a, b)
        row[a[:4]] = round(r["final"])
    row["worst"] = min(row[a[:4]] for a, _ in Y)
    rows.append(row)
df = pd.DataFrame(rows)
print(df.to_string(index=False))
