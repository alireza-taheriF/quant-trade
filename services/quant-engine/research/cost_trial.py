"""Post hoc hypothesis. Follows the original folds but models delayed fill returns."""

import sys
import pandas as pd
import numpy as np
from pathlib import Path
from lightgbm import LGBMRegressor
from .run import T, H, END, panel, trade, summarize


def evaluate(root, out, extension=False):
    start, finish, years = (
        (END, END + pd.DateOffset(years=1), (2024,))
        if extension
        else (T, END, (2022, 2023))
    )
    out.mkdir(exist_ok=True, parents=True)
    x, cols, _, books = panel(root, out, years[-1])
    for s, b in books.items():
        m = x.symbol == s
        # For a decision at t: bar timestamps are end times, open t+1 is indexed t+2.
        targets = np.log(b.open.shift(-6) / b.open.shift(-2))
        x.loc[m, "delayed"] = targets.reindex(x.index[m]).values
    parts = []
    for t in pd.date_range(start, finish, inclusive="left", freq="6MS"):
        a = x[(x.index + 5 * H < t) & x.delayed.notna()]
        b = x[
            (x.index >= t)
            & (x.index < t + pd.DateOffset(months=6))
            & (x.index + 5 * H <= finish)
        ]
        model = LGBMRegressor(
            n_estimators=65,
            num_leaves=9,
            min_child_samples=250,
            learning_rate=0.04,
            n_jobs=2,
            random_state=17,
            verbosity=-1,
        )
        model.fit(a[cols], a.delayed.clip(-0.10, 0.10))
        z = b[["symbol"]].copy()
        z["expected"] = model.predict(b[cols])
        z["above"] = b.sma200 > 0
        z["p"] = np.nan
        z["h"] = 4
        parts.append(z)
    z = pd.concat(parts)
    eq, tr = trade(z, books, net_filter=True, start=start, finish=finish)
    eq.to_csv(out / "delayed_equity.csv", index_label="utc")
    tr.drop(columns="p").to_csv(out / "delayed_trades.csv", index=False)
    print(summarize(eq, tr, years))
    pd.DataFrame(summarize(eq, tr, years)).to_csv(out / "delayed.csv", index=False)


if __name__ == "__main__":
    evaluate(*map(Path, sys.argv[1:3]), extension="--2024" in sys.argv)
