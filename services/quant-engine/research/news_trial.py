"""Exploratory ONLY: Hacker News titles may have been edited after submission."""

import json, sys
from pathlib import Path
from urllib.parse import urlparse
import pandas as pd
from engine.news import NewsItem, classify, score_series
from .run import T, END, fit, panel, metrics, trade, summarize, SYMS, H


def trial(root, out):
    x, cols, extra, books = panel(root, out)
    scored = []
    seen = set()
    files = sorted((root / "context" / "hn").glob("*.json"))
    assert len(files) == 48
    for f in files:
        for a in json.loads(f.read_text())["hits"]:
            if not a.get("title") or a["objectID"] in seen:
                continue
            seen.add(a["objectID"])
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
    print(len(seen), len(scored), flush=True)
    for s in SYMS:
        mask = x.symbol == s
        a = score_series(scored, x.index[mask], s, lag=H)
        x.loc[mask, ["news_score", "news_shock"]] = a.to_numpy()
    z = pd.concat(
        [
            fit(
                x, cols + ["fed", "hike", "news_score", "news_shock"], t, 4, out, "news"
            )
            for t in pd.date_range(T, END, inclusive="left", freq="6MS")
        ]
    )
    eq, tr = trade(z, books)
    tr.to_csv(out / "news_trades.csv", index=False)
    eq.to_csv(out / "news_equity.csv", index_label="utc")
    z.to_csv(out / "news_predictions.csv.gz", index_label="utc")
    print(metrics(z), summarize(eq, tr)[-1])
    (out / "news.json").write_text(
        json.dumps(
            dict(
                stories=len(seen),
                classified=len(scored),
                metrics=metrics(z),
                results=summarize(eq, tr),
            ),
            default=float,
            indent=2,
        )
    )


if __name__ == "__main__":
    trial(*map(Path, sys.argv[1:3]))
