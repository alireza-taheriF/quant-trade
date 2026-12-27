import hashlib, re
from pathlib import Path
import pandas as pd
import numpy as np

SYMS = ["BTC", "ETH", "SOL"]
H = pd.Timedelta(hours=1)


def download(root, end_year=2023):
    from concurrent.futures import ThreadPoolExecutor
    import requests

    def get(job):
        url, path = job
        if path.exists():
            return
        path.parent.mkdir(parents=True, exist_ok=True)
        r = requests.get(url, timeout=90)
        r.raise_for_status()
        path.write_bytes(r.content)

    jobs = []
    for s in SYMS:
        for folder, base in [("bars", "spot"), ("fut", "futures/um")]:
            start = (
                ("2020-09" if folder == "bars" else "2020-10")
                if s == "SOL"
                else "2020-01"
            )
            for m in pd.period_range(start, f"{end_year}-12", freq="M"):
                for suffix in ("", ".CHECKSUM"):
                    name = f"{s}USDT-1h-{m}.zip{suffix}"
                    jobs.append(
                        (
                            f"https://data.binance.vision/data/{base}/monthly/klines/{s}USDT/1h/{name}",
                            root / folder / name,
                        )
                    )
    ctx = root / "context"
    jobs.extend(
        [
            (
                "https://raw.githubusercontent.com/coinmetrics/data/master/csv/btc.csv",
                ctx / "btc.csv",
            ),
            ("https://api.alternative.me/fng/?limit=0", ctx / "sentiment.json"),
            (
                "https://www.federalreserve.gov/monetarypolicy/fomccalendars.htm",
                ctx / "fed.html",
            ),
        ]
    )
    with ThreadPoolExecutor(5) as pool:
        list(pool.map(get, jobs))
        for name in set(
            re.findall(r"monetary202[123]\d{4}a.htm", (ctx / "fed.html").read_text())
        ):
            get(
                (
                    "https://www.federalreserve.gov/newsevents/pressreleases/" + name,
                    ctx / name,
                )
            )


def read(folder, s, manifest, end_year=2023):
    frames = []
    for f in sorted(folder.glob(s + f"USDT-1h-202[0-{end_year % 10}]-*.zip")):
        digest = hashlib.sha256(f.read_bytes()).hexdigest()
        if digest != Path(str(f) + ".CHECKSUM").read_text().split()[0]:
            raise ValueError(f"checksum {f}")
        manifest[folder.name + "/" + f.name] = digest
        df = pd.read_csv(f, header=None, usecols=range(6), dtype=str)
        if df.iloc[0, 0] == "open_time":
            df = df.iloc[1:]
        df.columns = ["time", "open", "high", "low", "close", "volume"]
        df.index = (
            pd.to_datetime(df.pop("time").astype("int64"), unit="ms", utc=True) + H
        )
        frames.append(df.astype(float))
    a = pd.concat(frames)
    if (
        not a.index.is_unique
        or not a.index.is_monotonic_increasing
        or a.isna().any().any()
    ):
        raise ValueError("bad bars")
    if len(frames) != 12 * (end_year - 2023) + (
        48 if s != "SOL" else (40 if folder.name == "bars" else 39)
    ):
        raise ValueError("missing files " + s + str(folder))
    return a.asfreq("h")


def events(ctx):
    rows = []
    for f in sorted(ctx.glob("monetary202[123]*.htm")):
        t = f.read_text()
        assert "release at 2:00 p.m." in t
        action = re.search(
            "decided to (raise|keep|maintain|lower) the target range", t
        )[1]
        stamp = pd.Timestamp(f.name[8:16] + " 14:00", tz="America/New_York").tz_convert(
            "UTC"
        )
        rows.append((stamp + H, action, f.name))
    assert len(rows) == 24
    return pd.DataFrame(rows, columns=["available", "action", "source"])


def context(ctx, index):
    import json

    a = pd.read_csv(ctx / "btc.csv", index_col=0)
    a.index = pd.to_datetime(a.index, utc=True) + 72 * H
    d = a[["AdrActCnt", "TxCnt", "SplyCur", "FlowInExNtv", "FlowOutExNtv"]].pct_change(
        7, fill_method=None
    )
    d = d.replace([np.inf, -np.inf], np.nan).reindex(
        index, method="ffill", tolerance=30 * H
    )
    fg = pd.DataFrame(json.loads((ctx / "sentiment.json").read_text())["data"])
    fg.index = pd.to_datetime(fg.timestamp.astype(int), unit="s", utc=True) + 48 * H
    d["mood"] = (
        fg.value.astype(float)
        .sort_index()
        .reindex(index, method="ffill", tolerance=30 * H)
    )
    return d


def hn_download(root):
    import requests

    folder = root / "context" / "hn"
    folder.mkdir(exist_ok=True, parents=True)
    for t in pd.date_range("2020-01-01", "2023-12-01", freq="MS", tz="UTC"):
        start = int(t.timestamp()) - 1
        end = int((t + pd.DateOffset(months=1)).timestamp())
        r = requests.get(
            "https://hn.algolia.com/api/v1/search_by_date",
            params=dict(
                query="bitcoin",
                tags="story",
                numericFilters=f"created_at_i>{start},created_at_i<{end}",
                hitsPerPage=1000,
            ),
            timeout=60,
        )
        r.raise_for_status()
        if len(r.json()["hits"]) != r.json()["nbHits"]:
            raise ValueError("incomplete HN month")
        (folder / (t.strftime("%Y%m") + ".json")).write_bytes(r.content)
