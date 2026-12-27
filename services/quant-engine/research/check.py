"""Independent replay with compounded entry/exit ratios and raw open checks."""

from .run import T, END, H, SYMS, read
import pandas as pd
import numpy as np
from pathlib import Path
import sys


def audit(root, out):
    d = pd.read_csv(
        out / "predictions.csv.gz",
        parse_dates=["utc", "fit_at", "last_fit_label", "last_cal_label"],
    )
    assert (d.last_fit_label < d.fit_at - 90 * 24 * H).all()
    assert (d.last_cal_label < d.fit_at).all() and (d.fit_at <= d.utc).all()
    assert not d.duplicated(["utc", "h", "symbol"]).any()
    assert ((d.lo <= d.mid) & (d.mid <= d.hi)).all()
    tr = pd.read_csv(
        out / "main_trades.csv", parse_dates=["entry", "exit", "signal_at"]
    )
    assert (tr.entry == tr.signal_at + H).all()
    total = 0
    for s in SYMS:
        b = read(root / "bars", s, {})
        p = d[d.symbol == s].set_index("utc")
        for h, g in p.groupby("h"):
            np.testing.assert_allclose(g.price, b.close.reindex(g.index))
            np.testing.assert_allclose(
                g.actual, b.close.reindex(g.index + h * H), equal_nan=True
            )
        a = tr[tr.symbol == s].sort_values("entry")
        u = p[(p.h == 4) & (p.index.hour % 4 == 0)]
        u = u[b.open.reindex(u.index + 2 * H).notna().values]
        pos = (u.p >= 0.52) & u.above
        change = pos.astype(int).diff().fillna(pos.astype(int))
        assert list(a.entry) == list(u.index[change == 1] + H)
        assert list(a.exit) == list(u.index[change == -1] + H) + (
            [END] if pos.iloc[-1] else []
        )
        buy = b.open.reindex(a.entry + H).values
        sell = b.open.reindex(a.exit + H).values
        sell[a.exit == END] = b.close.loc[END]
        np.testing.assert_allclose(a.open, buy)
        np.testing.assert_allclose(a.close, sell)
        total += 1000 / 3 * np.prod(sell * 0.9985 / (buy * 1.0015))
    assert np.isclose(total, 1000 + tr.pnl.sum(), atol=1e-7, rtol=0)
    print(len(d), len(tr), total)
    g = d[(d.h == 4) & d.real.notna()].copy()
    g["correct"] = (g.p >= 0.5) == (g.real > 0)
    g["up"] = g.real > 0
    g.groupby((g.p * 20).astype(int) / 20).agg(
        n=("p", "size"), mean_p=("p", "mean"), actual_up=("up", "mean")
    ).to_csv(out / "calibration.csv")
    g.groupby(["symbol", "regime"]).agg(
        n=("p", "size"), accuracy=("correct", "mean")
    ).to_csv(out / "regime.csv")
    e = pd.read_csv(out / "main_equity.csv", index_col=0, parse_dates=True)
    print(e.iloc[-1])
    monthly = e.total.iloc[:-1].resample("ME").last()
    monthly.iloc[-1] = total
    monthly.to_csv(out / "monthly.csv")


if __name__ == "__main__":
    audit(*map(Path, sys.argv[1:3]))
