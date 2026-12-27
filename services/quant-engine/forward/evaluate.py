from .lab import *
from math import sqrt


def ledger(book, tr, start, end, cost):
    idx = pd.date_range(start, end, freq="h", inclusive="left")
    eq = pd.DataFrame(index=idx)
    details = []
    for s, b in book.items():
        opening = b.open.shift(-1).reindex(idx)
        assert opening.notna().all()
        wealth = np.zeros(len(idx))
        cash = 1000 / 3
        last = 0
        for r in tr[tr.symbol == s].itertuples():
            i, j = idx.get_loc(r.buy), idx.get_loc(r.sell)
            assert (
                i >= last and opening.iloc[i] == r.entry and opening.iloc[j] == r.exit
            )
            wealth[last:i] = cash
            qty = cash / (r.entry * (1 + cost))
            wealth[i:j] = qty * opening.iloc[i:j]
            new = qty * r.exit * (1 - cost)
            details.append(
                dict(
                    symbol=s,
                    signal=r.signal,
                    buy=r.buy,
                    sell=r.sell,
                    entry=r.entry,
                    exit=r.exit,
                    prob=r.prob,
                    pnl=new - cash,
                    fees=qty * cost * (r.entry + r.exit),
                    units=qty,
                )
            )
            cash = new
            last = j
        wealth[last:] = cash
        eq[s] = wealth
    eq["total"] = eq.sum(axis=1)
    eq["hold"] = sum(
        (b.open.shift(-1).reindex(idx) / b.open.shift(-1).loc[start + H])
        * 1000
        / 3
        / (1 + cost)
        for b in book.values()
    )
    eq.loc[start, "hold"] = 1000
    eq.loc[idx[-1], "hold"] *= 1 - cost
    assert np.isclose(eq.total.iloc[-1] - 1000, sum(r["pnl"] for r in details))
    return eq, pd.DataFrame(details)


def report(book, z, h, cfg, start, end, out, name):
    subset = z[(z.index >= start) & (z.index < end)]
    tr = deals(subset, h, cfg["threshold"], cfg["trend"], end)
    a = subset[subset.index + (h + 1) * H < end].dropna()
    eq, details = ledger(book, tr, start, end, C)
    stress, _ = ledger(book, tr, start, end, C * 2)
    eq.to_csv(out / (name + "_equity.csv"), index_label="utc")
    details.to_csv(out / (name + "_deals.csv"), index=False)
    n = len(tr)
    win = tr.win.mean() if n else 0
    low = (
        (
            win
            + 1.96**2 / (2 * n)
            - 1.96 * sqrt((win * (1 - win) + 1.96**2 / (4 * n)) / n)
        )
        / (1 + 1.96**2 / n)
        if n
        else 0
    )
    gap = abs(tr.prob.mean() - win) if n else 1
    stats = dict(
        sample=name,
        forecasts=len(a),
        n=n,
        wins=int(tr.win.sum()),
        win=win,
        wilson_low=low,
        p=tr.prob.mean() if n else None,
        baseline=a.y.mean(),
        brier=((a.prob - a.y) ** 2).mean(),
        constant=((a.base - a.y) ** 2).mean(),
        final=eq.total.iloc[-1],
        double_cost=stress.total.iloc[-1],
        hold=eq.hold.iloc[-1],
        dd=(eq.total / eq.total.cummax() - 1).min(),
    )
    stats["accepted"] = bool(
        n >= 100
        and win >= 0.60
        and gap <= 0.05
        and stats["brier"] < stats["constant"]
        and stats["final"] > 1000
        and stats["double_cost"] > 1000
        and stats["dd"] > -0.20
    )
    return stats


def run(root, out):
    cfg = json.loads((out / "choice.json").read_text())
    h = cfg["h"]
    start = ts(2025)
    new = ts("2026-12-09")
    book = load(root, out, True)
    end = min(b.index[-1] for b in book.values())
    d, cols = panel(book, h)
    params = model(d[d.index < start], cols, start, h, cfg["kind"])
    z = scores(d, cols, start, end, h, params)
    z.loc[z.index + (h + 1) * H >= end, ["exit", "y"]] = np.nan
    z.to_csv(out / "scores.csv.gz", index_label="utc")
    stats = [
        report(book, z, h, cfg, t, u, out, k)
        for k, t, u in [
            ("whole", start, end),
            ("archive", start, new),
            ("fresh", new, end),
            ("2025", start, ts(2026)),
            ("2026", ts(2026), end),
        ]
    ]
    print(pd.DataFrame(stats).to_string(index=False))
    pd.DataFrame(stats).to_csv(out / "summary.csv", index=False)
    a = z.dropna().copy()
    a["bin"] = (a.prob * 20).astype(int) / 20
    a.groupby(["symbol", "bin"]).agg(
        n=("y", "size"), estimated=("prob", "mean"), actual=("y", "mean")
    ).to_csv(out / "calibration.csv")
    # All out-of-sample candle opens for independent verification.
    for s, b in book.items():
        x = b.loc[start - 900 * H :].reset_index(names="end")
        x["openTime"] = (x.end - H).map(lambda v: int(v.timestamp() * 1000))
        x["closeTime"] = x.openTime + 3599999
        x.drop(columns="end").to_json(
            out / (s + ".json"), orient="records", double_precision=14
        )
    from .pine import export

    export(cfg, params, out, cols)


if __name__ == "__main__":
    run(*map(Path, sys.argv[1:3]))
