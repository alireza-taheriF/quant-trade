"""python -m research.run DATA_DIR OUTPUT_DIR [--fetch]"""

import sys, json
from pathlib import Path
import numpy as np
import pandas as pd
from engine.probability import features, direction_models, quantiles, predict, stratify
from .data import read, events, context, SYMS, H, download

T = pd.Timestamp("2022-01-01", tz="UTC")
END = pd.Timestamp("2024-01-01", tz="UTC")


def panel(root, out, end_year=2023):
    manifest = {}
    tables = []
    books = {}
    fed = events(root / "context")
    fed.to_csv(out / "fed.csv", index=False)
    for s in SYMS:
        bars = read(root / "bars", s, manifest, end_year)
        perp = read(root / "fut", s, manifest, end_year)
        books[s] = bars
        x = features(bars, perp.close)
        cols = list(x)
        x["fed"] = 0.0
        x["hike"] = 0.0
        for r in fed.itertuples():
            mask = (x.index >= r.available) & (x.index < r.available + 24 * H)
            x.loc[mask, "fed"] = 1.0
            x.loc[mask, "hike"] = float(r.action == "raise")
        extra = context(root / "context", bars.index)
        x = x.join(extra)
        x["symbol"] = s
        x["price"] = bars.close
        for h in (1, 4, 24):
            x["y" + str(h)] = np.log(bars.close.shift(-h) / bars.close)
        tables.append(x.dropna(subset=cols))
    (out / "checksums.json").write_text(json.dumps(manifest, indent=2))
    return pd.concat(tables).sort_index(), cols, list(extra), books


def split(x, t, h):
    cal = t - 90 * 24 * H
    y = x["y" + str(h)]
    return (
        (x.index + h * H < cal) & y.notna(),
        (x.index >= cal) & (x.index + h * H < t) & y.notna(),
        (x.index >= t)
        & (x.index < t + pd.DateOffset(months=6))
        & (x.index + h * H <= END),
    )


def fit(x, cols, t, h, out, kind):
    train, cal, test = split(x, t, h)
    y = x["y" + str(h)]
    assert x.index[train].max() + h * H < x.index[cal].min()
    assert x.index[cal].max() + h * H < x.index[test].min()
    X = x[cols]
    l, b, k = direction_models(X[train], y[train] > 0, X[cal], y[cal] > 0)
    q = quantiles(X[train], y[train]) if kind == "main" else []
    z = predict((l, b, k, q), X[test])
    z["symbol"] = x.symbol[test].values
    z["real"] = y[test].values
    z["h"] = h
    z["baseline"] = (y[cal] > 0).mean()
    z["price"] = x.price[test].values
    z["above"] = x.sma200[test].values > 0
    z["regime"] = stratify(x[test])
    z["fit_at"] = t
    z["last_fit_label"] = x.index[train].max() + h * H
    z["last_cal_label"] = x.index[cal].max() + h * H
    if q:
        for c in ("lo", "mid", "hi"):
            z[c] = z.price * np.exp(z[c])
        z["actual"] = z.price * np.exp(z.real)
    print(kind, h, t, len(z), flush=True)
    return z


def metrics(df):
    d = df.dropna(subset=["real"]).copy()
    y = (d.real > 0).astype(float)
    p = d.p
    m = dict(
        n=len(d),
        accuracy=((p >= 0.5) == y).mean(),
        up=y.mean(),
        mean_p=p.mean(),
        brier=((p - y) ** 2).mean(),
        constant_brier=((d.baseline - y) ** 2).mean(),
        lgb_brier=((d.lgb - y) ** 2).mean(),
        cat_brier=((d.cat - y) ** 2).mean(),
        ece=(y - p).groupby((p * 20).astype(int)).sum().abs().sum() / len(d),
    )
    if "mid" in d:
        m.update(
            coverage=d.actual.between(d.lo, d.hi).mean(),
            mape=(d.mid / d.actual - 1).abs().mean(),
            naive_mape=(d.price / d.actual - 1).abs().mean(),
            width=((d.hi - d.lo) / d.price).mean(),
        )
    return m


def trade(pred, books, cost=0.0015, hold=False, net_filter=False, start=T, finish=END):
    idx = pd.date_range(start, finish, freq="h")
    equity = pd.DataFrame(index=idx)
    ledger = []
    for s, bars in books.items():
        d = pred[(pred.symbol == s) & (pred.h == 4) & (pred.index.hour % 4 == 0)]
        orders = {r.Index + H: r for r in d.itertuples()}
        cash = 1000 / 3
        units = 0.0
        marks = []
        opens = bars.open.shift(-1).reindex(idx)
        closes = bars.close.reindex(idx).ffill()
        for stamp, px, mark in zip(idx, opens, closes):
            signal = orders.get(stamp)
            end = stamp == finish
            if end:
                px = mark
            if end or (signal is not None and np.isfinite(px)):
                buy = not end and (hold or (signal.p >= 0.52 and signal.above))
                if net_filter and not end:
                    buy = signal.above and signal.expected > (
                        0 if units else np.log((1 + cost) / (1 - cost))
                    )
                if buy and not units:
                    initial = cash
                    units = cash / (px * (1 + cost))
                    cash = 0.0
                    entry = stamp
                    paid = px
                    p = signal.p
                elif not buy and units:
                    cash = units * px * (1 - cost)
                    ledger.append(
                        dict(
                            symbol=s,
                            signal_at=entry - H,
                            entry=entry,
                            exit=stamp,
                            p=p,
                            open=paid,
                            close=px,
                            units=units,
                            costs=units * (px + paid) * cost,
                            pnl=cash - initial,
                        )
                    )
                    units = 0.0
            marks.append(cash + units * (px if np.isfinite(px) else mark))
        equity[s] = marks
    equity["total"] = equity.sum(axis=1)
    return equity, pd.DataFrame(ledger).sort_values("exit")


def summarize(eq, tr, years=(2022, 2023)):
    results = []
    for year in [*map(str, years), "all"]:
        a = eq.index[0] if year == "all" else pd.Timestamp(year + "-01-01", tz="UTC")
        b = eq.index[-1] if year == "all" else a + pd.DateOffset(years=1)
        z = eq.total.loc[a:b]
        v = tr[(tr.exit > a) & (tr.exit <= b)]
        results.append(
            dict(
                year=year,
                start=z.iloc[0],
                end=z.iloc[-1],
                net=z.iloc[-1] - z.iloc[0],
                ret=z.iloc[-1] / z.iloc[0] - 1,
                dd=(z / z.cummax() - 1).min(),
                trades=len(v),
                wins=(v.pnl > 0).sum(),
                profits=v.pnl.clip(lower=0).sum(),
                losses=v.pnl.clip(upper=0).sum(),
                costs=v.costs.sum(),
            )
        )
    return results


def run(root, out):
    out.mkdir(exist_ok=True, parents=True)
    x, cols, extra, books = panel(root, out)
    stats = []
    variants = {
        "main": cols,
        "simple": cols[:11],
        "technical": [c for c in cols if not c.startswith("basis")],
        "fed": cols + ["fed", "hike"],
        "revised_context": cols + ["fed", "hike"] + extra,
    }
    for key, c in variants.items():
        z = pd.concat(
            [
                fit(x, c, t, h, out, key)
                for h in ([4, 1, 24] if key == "main" else [4])
                for t in pd.date_range(T, END, inclusive="left", freq="6MS")
            ]
        )
        if key == "main":
            z.to_csv(out / "predictions.csv.gz", index_label="utc")
        for h, g in z.groupby("h"):
            for coin, df in [("all", g), *list(g.groupby("symbol"))]:
                stats.append(dict(variant=key, h=h, asset=coin, **metrics(df)))
        pd.DataFrame(stats).to_csv(out / "metrics.csv", index=False)
        for label, cost, hold in (
            [
                (key, 0.0015, False),
                ("stress", 0.003, False),
                ("hold", 0.0015, True),
                ("zero", 0, False),
            ]
            if key == "main"
            else [(key, 0.0015, False)]
        ):
            eq, tr = trade(z, books, cost, hold)
            if label in ("main", "hold"):
                eq.to_csv(out / (label + "_equity.csv"), index_label="utc")
                tr.to_csv(out / (label + "_trades.csv"), index=False)
            summary = pd.DataFrame(summarize(eq, tr))
            summary.insert(0, "strategy", label)
            summary.to_csv(
                out / "results.csv",
                mode="w" if label == "main" else "a",
                index=False,
                header=label == "main",
            )


if __name__ == "__main__":
    root, out = map(Path, sys.argv[1:3])
    if "--fetch" in sys.argv:
        download(root)
    run(root, out)
