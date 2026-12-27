"""Chronological, pooled net-profit classifiers. Index is candle close UTC."""

from pathlib import Path
import numpy as np
import pandas as pd
import sys, json, hashlib
from sklearn.linear_model import LogisticRegression
from sklearn.neural_network import MLPClassifier
from sklearn.ensemble import GradientBoostingClassifier
from engine import indicators as I
from research.data import read, H, SYMS


def ts(date):
    return pd.Timestamp(str(date), tz="UTC")


C = 0.0015


def load(root, out, extended=False):
    hashes = {}
    book = {}
    for s in SYMS:
        b = read(root / "bars", s, hashes, 2024)
        if extended:
            parts = [b]
            for f in sorted((root / "newbars").glob(s + "USDT-1h-*.zip")):
                sha = hashlib.sha256(f.read_bytes()).hexdigest()
                if sha != Path(str(f) + ".CHECKSUM").read_text().split()[0]:
                    raise ValueError(f)
                hashes[f.name] = sha
                a = pd.read_csv(
                    f,
                    usecols=range(6),
                    names=["t", "open", "high", "low", "close", "volume"],
                    header=None,
                )
                a.index = pd.to_datetime(a.pop("t"), unit="us", utc=True) + H
                parts.append(a)
            b = pd.concat(parts)
            expected = pd.date_range(ts(2025) + H, b.index[-1], freq="h")
            assert b.index.is_unique and b.index.is_monotonic_increasing
            assert b.loc[expected].notna().all().all() and b.index[-1] >= ts(
                "2026-12-09"
            )
        book[s] = b
    (out / ("manifest.json" if extended else "dev_manifest.json")).write_text(
        json.dumps(hashes, indent=2)
    )
    return book


def factors(b):
    c = b.close
    x = pd.DataFrame(index=c.index)
    for n in (1, 4, 12, 24, 72, 168):
        x[f"r{n}"] = np.log(c / c.shift(n))
    x["vol"] = x.r1.rolling(24).std(ddof=0)
    x["volume"] = b.volume / b.volume.rolling(24).mean()
    x["range"] = (b.high - b.low) / c
    x["body"] = c / b.open - 1
    x["rsi"] = I.rsi(c)
    x["hist"] = I.macd(c)["hist"] / c
    x["trend"] = c / c.rolling(200).mean() - 1
    x["bb"] = I.bollinger(c).pct_b
    x["cloud"] = I.ichimoku(b).cloud_pos
    return x.replace([np.inf, -np.inf], np.nan)


def panel(book, h):
    data = []
    for s, b in book.items():
        x = factors(b)
        names = list(x)
        x["symbol"] = s
        x["entry"] = b.open.shift(-2)
        x["exit"] = b.open.shift(-2 - h)
        x["y"] = (x.exit * (1 - C) > x.entry * (1 + C)).astype(int)
        data.append(x)
    return pd.concat(data).sort_index(kind="stable").dropna(subset=names), names


def model(d, cols, t, h, kind):
    cut = t - 180 * 24 * H
    known = d.dropna(subset=["entry", "exit"])
    a = known[known.index + (h + 1) * H < cut]
    b = known[(known.index >= cut) & (known.index + (h + 1) * H < t)]
    assert (
        a.index.max() + (h + 1) * H < b.index.min() and b.index.max() + (h + 1) * H < t
    )
    mean = a[cols].mean().values
    std = a[cols].std().values

    def norm(data):
        return ((data[cols].values - mean) / std).clip(-5, 5)

    models = {
        "linear": LogisticRegression(C=0.1, max_iter=200),
        "neural": MLPClassifier(
            (12,),
            activation="relu",
            alpha=0.5,
            max_iter=45,
            batch_size=512,
            random_state=42,
        ),
        "trees": GradientBoostingClassifier(
            n_estimators=20,
            max_depth=2,
            min_samples_leaf=200,
            learning_rate=0.13,
            random_state=42,
        ),
    }
    m = models[kind].fit(norm(a), a.y)
    raw = m.predict_proba(norm(b))[:, 1]
    cal = LogisticRegression(C=1).fit(((raw - 0.5) * 10)[:, None], b.y)
    return m, mean, std, cal, float(b.y.mean())


def scores(d, cols, start, end, h, params):
    m, mu, sd, cal, base = params
    z = d[(d.index >= start) & (d.index < end)]
    p = m.predict_proba(((z[cols].values - mu) / sd).clip(-5, 5))[:, 1]
    r = z[["symbol", "trend", "entry", "exit", "y"]].copy()
    r["prob"] = cal.predict_proba(((p - 0.5) * 10)[:, None])[:, 1]
    r["base"] = base
    return r


def deals(pred, h, threshold, trend, end):
    active = pred[(pred.prob >= threshold) & ((pred.trend > 0) if trend else True)]
    trades = []
    for s, g in active.groupby("symbol"):
        free = ts(2000)
        for r in g.itertuples():
            if r.Index < free:
                continue
            enter = r.Index + H
            free = enter + h * H
            if free >= end:
                break
            if not np.isfinite(r.entry) or not np.isfinite(r.exit):
                continue
            trades.append(
                [s, r.Index, enter, free, r.entry, r.exit, r.prob, r.y, r.base]
            )
    return pd.DataFrame(
        trades,
        columns=[
            "symbol",
            "signal",
            "buy",
            "sell",
            "entry",
            "exit",
            "prob",
            "win",
            "base",
        ],
    )


def quick(tr):
    if not len(tr):
        return 0.0, 0.0
    r = tr.exit * (1 - C) / (tr.entry * (1 + C))
    curve = (
        r.groupby(tr.symbol)
        .cumprod()
        .groupby([tr.sell, tr.symbol])
        .last()
        .unstack()
        .reindex(columns=SYMS)
        .ffill()
        .fillna(1)
        .mean(axis=1)
    )
    return float(curve.iloc[-1] - 1), float(
        (curve / curve.cummax().clip(lower=1) - 1).min()
    )


def develop(root, out):
    book = load(root, out)
    results = []
    for h in (6, 12, 24, 48):
        d, cols = panel(book, h)
        for kind in ("linear", "neural", "trees"):
            predictions = []
            for yr in (2022, 2023, 2024):
                t = ts(yr)
                predictions.append(
                    scores(d, cols, t, ts(yr + 1), h, model(d, cols, t, h, kind))
                )
            for threshold in (0.50, 0.52, 0.55, 0.58, 0.60):
                for trend in (0, 1):
                    trials = [
                        deals(a, h, threshold, trend, ts(yr + 1))
                        for a, yr in zip(predictions, (2022, 2023, 2024))
                    ]
                    returns, dd = map(np.array, zip(*(quick(tr) for tr in trials)))
                    score = np.median(returns) + min(dd) + min(0, min(returns))
                    results.append(
                        dict(
                            h=h,
                            kind=kind,
                            threshold=threshold,
                            trend=trend,
                            score=score,
                            min_n=min(map(len, trials)),
                            trades=sum(map(len, trials)),
                            win=pd.concat(trials).win.mean(),
                            r22=returns[0],
                            r23=returns[1],
                            r24=returns[2],
                            exit_dd=min(dd),
                        )
                    )
            print(h, kind, flush=True)
    table = pd.DataFrame(results).sort_values("score", ascending=False)
    table.to_csv(out / "validation.csv", index=False)
    choice = table[table.min_n >= 30].iloc[0].to_dict()
    (out / "choice.json").write_text(json.dumps(choice, indent=2))
    print(choice)


if __name__ == "__main__":
    develop(*map(Path, sys.argv[1:3]))
