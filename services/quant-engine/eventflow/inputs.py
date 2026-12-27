"""Public historical data. Labels never enter feature construction."""

import json, re, hashlib
from pathlib import Path
from urllib.parse import urlparse
import pandas as pd
import numpy as np
from engine.news import NewsItem, classify, score_series
from forward.lab import H, SYMS, factors, ts


def digest(f):
    return hashlib.sha256(f.read_bytes()).hexdigest()


def market(root, s, manifest):
    rows = []
    for date in pd.period_range(
        "2020-09" if s == "SOL" else "2020-01", "2024-12", freq="M"
    ):
        f = root / "bars" / f"{s}USDT-1h-{date}.zip"
        sha = digest(f)
        if sha != Path(str(f) + ".CHECKSUM").read_text().split()[0]:
            raise ValueError(f"checksum {f.name}")
        manifest[f.name] = sha
        a = pd.read_csv(f, header=None, usecols=[0, 1, 2, 3, 4, 5, 7, 8, 10])
        a.columns = [
            "ms",
            "open",
            "high",
            "low",
            "close",
            "volume",
            "quote",
            "trades",
            "buy",
        ]
        a.index = pd.to_datetime(a.pop("ms"), unit="ms", utc=True) + H
        rows.append(a)
    a = pd.concat(rows)
    if (
        a.index.has_duplicates
        or not a.index.is_monotonic_increasing
        or a.isna().any().any()
    ):
        raise ValueError("incomplete or duplicated input")
    if not (
        (a.buy >= 0)
        & (a.buy <= a.quote + 1e-6)
        & (a.trades >= 0)
        & (a.low > 0)
        & (a.high >= a.low)
    ).all():
        raise ValueError("bad trade fields")
    return a.asfreq("h")


def flow(b):
    out = pd.DataFrame(index=b.index)
    for n in (1, 6, 24):
        q = b.quote.rolling(n).sum()
        out[f"imbalance{n}"] = 2 * b.buy.rolling(n).sum() / q.replace(0, np.nan) - 1
    out["activity"] = b.trades / b.trades.rolling(24).mean()
    avg = b.quote / b.trades.replace(0, np.nan)
    out["relative_size"] = avg / avg.rolling(24).median()
    out["divergence"] = out.imbalance6 * np.sign(np.log(b.close / b.close.shift(6)))
    return out.replace([np.inf, -np.inf], np.nan)


def stories(ctx, manifest):
    scored = []
    ids = set()
    dates = pd.period_range("2020-01", "2024-12", freq="M")
    for month in dates:
        f = ctx / "hn" / (month.strftime("%Y%m") + ".json")
        manifest[f.name] = digest(f)
        obj = json.loads(f.read_text())
        if len(obj["hits"]) != obj["nbHits"]:
            raise ValueError(f"Incomplete {month}")
        for a in obj["hits"]:
            if not a.get("title") or a["objectID"] in ids:
                continue
            ids.add(a["objectID"])
            url = a.get("url") or ""
            r = classify(
                NewsItem(
                    pd.Timestamp(a["created_at"]),
                    a["title"],
                    source=urlparse(url).hostname or "HN",
                    url=url,
                )
            )
            if r:
                scored.append(r)
    decisions = []
    for f in sorted(ctx.glob("monetary202[1234]*a.htm")):
        manifest[f.name] = digest(f)
        text = f.read_text()
        assert "release at 2:00 p.m." in text
        stamp = pd.Timestamp(f.name[8:16] + " 14:00", tz="America/New_York").tz_convert(
            "UTC"
        )
        action = re.search(
            "decided to (raise|keep|maintain|lower) the target range", text
        )[1]
        decisions.append((stamp, action))
    assert len(decisions) == 32
    return scored, decisions, len(ids)


def event_features(stories, feds, s, idx, lag):
    out = score_series(stories, idx, s, lag=lag * H)
    out["fed"] = 0
    out["action"] = 0
    for stamp, action in feds:
        mask = (idx >= stamp + H) & (idx < stamp + 25 * H)
        out.loc[mask, "fed"] = 1
        out.loc[mask, "action"] = {"raise": 1, "lower": -1}.get(action, 0)
    return out


def assemble(root, out):
    manifest = {}
    snapshot = root / "events.csv.gz"
    if snapshot.exists():
        archive = pd.read_csv(
            snapshot, index_col="utc", parse_dates=True, float_precision="round_trip"
        )
        meta = json.loads((root / "sources.json").read_text())
        manifest.update(meta["sha256"])
        for key in list(manifest):
            if key.endswith(".zip"):
                del manifest[key]
    else:
        news, feds, count = stories(root / "context", manifest)
    book = {}
    samples = []
    for s in SYMS:
        b = market(root, s, manifest)
        book[s] = b
        x = factors(b)
        g = flow(b)
        if snapshot.exists():
            t = archive[archive.symbol == s].drop(columns="symbol")
            assert t.index.equals(b.index)
            e = t.loc[:, ~t.columns.str.endswith("_late")]
            slow = t.loc[:, t.columns.str.endswith("_late")]
        else:
            e = event_features(news, feds, s, b.index, 1)
            slow = event_features(news, feds, s, b.index, 24).add_suffix("_late")
        row = x.join(g).join(e).join(slow)
        row["symbol"] = s
        row["entry"] = b.open.shift(-2)
        for h in (6, 24):
            row["exit" + str(h)] = b.open.shift(-2 - h)
        samples.append(row)
    data = pd.concat(samples).sort_index(kind="stable")
    if not snapshot.exists():
        data[["symbol"] + list(e) + list(slow)].to_csv(
            out / "events.csv.gz", index_label="utc"
        )
    data = data.dropna(subset=list(x) + list(g))
    meta = (
        meta["metadata"]
        if snapshot.exists()
        else dict(
            titles=count,
            classified=len(news),
            fed=len(feds),
            missing_hourly={s: int(b.open.isna().sum()) for s, b in book.items()},
        )
    )
    print(meta, flush=True)
    (out / "sources.json").write_text(
        json.dumps(dict(metadata=meta, sha256=manifest), indent=2)
    )
    cols = list(x)
    return (
        data,
        book,
        {
            "base": cols,
            "flow": cols + list(g),
            "events": cols + list(e),
            "both": cols + list(g) + list(e),
            "delayed": cols + list(g) + list(slow),
        },
    )
