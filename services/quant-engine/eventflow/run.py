"""python -m eventflow.run DATA_DIR RESULTS_DIR"""

import sys
from pathlib import Path
import numpy as np
import pandas as pd
from lightgbm import LGBMClassifier, LGBMRegressor
from sklearn.linear_model import LogisticRegression
from forward.lab import H, C, ts, SYMS
from .inputs import assemble


def fit(data, cols, t, h):
    cut = t - 180 * 24 * H
    known = data.dropna(subset=["entry", "exit"])
    a = known[known.index + (h + 1) * H < cut]
    b = known[(known.index >= cut) & (known.index + (h + 1) * H < t)]
    assert (
        a.index.max() + (h + 1) * H < b.index.min() and b.index.max() + (h + 1) * H < t
    )
    opts = dict(
        n_estimators=60,
        num_leaves=9,
        learning_rate=0.045,
        min_child_samples=250,
        random_state=17,
        verbosity=-1,
        n_jobs=2,
        deterministic=True,
        force_col_wise=True,
    )
    clf = LGBMClassifier(**opts).fit(a[cols], a.y)
    reg = LGBMRegressor(**opts).fit(a[cols], a.net.clip(-0.10, 0.10))
    cal = LogisticRegression().fit((clf.predict_proba(b[cols])[:, 1:2] - 0.5) * 10, b.y)
    return clf, reg, cal, a.vol.quantile(0.9), b.y.mean()


def forecast(data, cols, year, h):
    t = ts(year)
    u = ts(year + 1)
    clf, reg, cal, v, base = fit(data, cols, t, h)
    z = data[(data.index >= t) & (data.index < u)].copy()
    z["p"] = cal.predict_proba((clf.predict_proba(z[cols])[:, 1:2] - 0.5) * 10)[:, 1]
    z["edge"] = reg.predict(z[cols])
    z["quiet"] = z.vol < v
    z["base"] = base
    return z[
        [
            "symbol",
            "p",
            "edge",
            "quiet",
            "base",
            "trend",
            "entry",
            "exit",
            "net",
            "y",
            "fed",
            "news_score",
        ]
    ]


def simulate(pred, book, h, select, cost):
    start, end = ts(2022), ts(2025)
    times = pd.date_range(start, end, freq="h", inclusive="left")
    balances = pd.DataFrame(index=times)
    history = []
    for s, b in book.items():
        opening = b.open.shift(-1).reindex(times)
        marks = opening.ffill()
        assert marks.notna().all()
        wealth = np.zeros(len(times))
        cash = 1000 / len(book)
        last = 0
        mask = (
            (pred.p >= 0.55) & (pred.edge > 0.003) & (pred.trend > 0) & pred.quiet
            if select
            else (pred.p >= 0.50)
        )
        signals = pred[mask & (pred.symbol == s)]
        for r in signals.itertuples():
            i = times.get_loc(r.Index) + 1
            j = i + h
            if i - 1 < last:
                continue
            if j >= len(times):
                break
            if not np.isfinite(opening.iloc[i]):
                continue
            while j < len(times) and not np.isfinite(opening.iloc[j]):
                j += 1
            if j >= len(times):
                raise ValueError("missing final fill")
            buy, sell = opening.iloc[i], opening.iloc[j]
            qty = cash / (buy * (1 + cost))
            wealth[last:i] = cash
            wealth[i:j] = qty * marks.iloc[i:j]
            new = qty * sell * (1 - cost)
            history.append(
                dict(
                    symbol=s,
                    signal=r.Index,
                    buy=times[i],
                    sell=times[j],
                    entry=buy,
                    exit=sell,
                    p=r.p,
                    pnl=new - cash,
                    cost=qty * cost * (buy + sell),
                    edge=r.edge,
                )
            )
            cash = new
            last = j
        wealth[last:] = cash
        balances[s] = wealth
    eq = balances.sum(axis=1)
    assert np.isclose(1000 + sum(t["pnl"] for t in history), eq.iloc[-1])
    return eq, pd.DataFrame(
        history,
        columns=[
            "symbol",
            "signal",
            "buy",
            "sell",
            "entry",
            "exit",
            "p",
            "pnl",
            "cost",
            "edge",
        ],
    )


def interval(diff):
    # Same resampling blocks across all assets to retain shared market moves.
    daily = diff.groupby(diff.index.normalize()).mean()
    rng = np.random.default_rng(413)
    i = rng.integers(0, len(daily), size=(2000, (len(daily) + 6) // 7))
    draws = np.mean(
        [daily.values[(i + j) % len(daily)].mean(axis=1) for j in range(7)], axis=0
    )
    return np.quantile(draws, [0.025, 0.975])


def run(root, out):
    out.mkdir(exist_ok=True, parents=True)
    data, book, sets = assemble(root, out)
    metrics = []
    results = []
    trades = []
    curves = {}
    predictions = []
    for h in (6, 24):
        d = data.copy()
        d["exit"] = d["exit" + str(h)]
        d["net"] = np.log(d.exit * (1 - C) / (d.entry * (1 + C)))
        d["y"] = (d.net > 0).astype(float).where(d.net.notna())
        for name, cols in sets.items():
            z = pd.concat([forecast(d, cols, y, h) for y in [2022, 2023, 2024]])
            z.loc[z.index + (h + 1) * H >= ts(2025), ["exit", "net", "y"]] = np.nan
            predictions.append(z.assign(variant=name, h=h))
            a = z.dropna(subset=["y"])
            loss = (a.p - a.y) ** 2
            if name == "base":
                ref = loss.copy()
                keys = a.symbol.copy()
            assert a.symbol.equals(keys)
            diff = loss - ref
            lo, hi = interval(diff)
            metrics.append(
                dict(
                    h=h,
                    variant=name,
                    n=len(a),
                    brier=loss.mean(),
                    constant=((a.base - a.y) ** 2).mean(),
                    delta=diff.mean(),
                    low=lo,
                    high=hi,
                    accuracy=((a.p >= 0.5) == a.y).mean(),
                    positive=a.y.mean(),
                )
            )
            for select in [False, True]:
                eq, tr = simulate(z, book, h, select, C)
                stress, _ = simulate(z, book, h, select, 2 * C)
                n = len(tr)
                rate = (tr.pnl > 0).mean() if n else 0
                annual = [eq.loc[str(y)].iloc[-1] for y in [2022, 2023, 2024]]
                ret = np.diff([1000] + annual) / np.array([1000] + annual[:-1])
                dd = (eq / eq.cummax() - 1).min()
                policy = "selective" if select else "standard"
                curves[f"{h}_{name}_{policy}"] = eq
                if n:
                    trades.append(tr.assign(h=h, variant=name, policy=policy))
                results.append(
                    dict(
                        h=h,
                        variant=name,
                        policy=policy,
                        n=n,
                        win=rate,
                        forecast=tr.p.mean() if n else None,
                        balance=eq.iloc[-1],
                        stress=stress.iloc[-1],
                        drawdown=dd,
                        r22=ret[0],
                        r23=ret[1],
                        r24=ret[2],
                        passed=bool(
                            n >= 100
                            and rate >= 0.6
                            and min(ret) > 0
                            and stress.iloc[-1] > 1000
                            and dd >= -0.20
                            and diff.mean() < 0
                        ),
                    )
                )
            print(h, name, flush=True)
    pd.DataFrame(metrics).to_csv(out / "metrics.csv", index=False)
    pd.DataFrame(results).to_csv(out / "portfolios.csv", index=False)
    pd.DataFrame(curves).to_csv(out / "equity.csv.gz", index_label="utc")
    pd.concat(trades).to_csv(out / "trades.csv.gz", index=False)
    pd.concat(predictions).to_csv(
        out / "predictions.csv.gz", index_label="utc", float_format="%.9g"
    )


if __name__ == "__main__":
    run(*map(Path, sys.argv[1:3]))
