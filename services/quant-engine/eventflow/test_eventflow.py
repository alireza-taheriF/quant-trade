from datetime import datetime, timezone, timedelta
from .capture import records, connect
from .inputs import flow
import numpy as np
import pandas as pd


def test_direction_and_causality():
    z = pd.DataFrame(
        dict(
            quote=np.full(80, 100.0),
            buy=np.full(80, 75.0),
            trades=np.arange(80) + 1.0,
            close=np.arange(80) + 100.0,
        )
    )
    old = flow(z)
    assert old.imbalance24.iloc[40] == 0.5
    z.loc[50:, "buy"] = 2.0
    pd.testing.assert_frame_equal(old.iloc[:50], flow(z).iloc[:50])


def test_old_news_cannot_backdate():
    seen = datetime(2026, 1, 1, tzinfo=timezone.utc)
    body = "<rss><channel><item><title>Bitcoin</title><link>https://example.org/a</link><pubDate>Sat, 01 Jan 2022 00:00:00 GMT</pubDate></item></channel></rss>"
    db = connect(":memory:")
    for t in (seen, seen + timedelta(days=1)):
        db.executemany(
            "INSERT OR IGNORE INTO observations VALUES(?,?,?,?,?,?)",
            records("news", "test", body, t),
        )
    assert db.execute(
        "SELECT count(*),min(available_at) FROM observations"
    ).fetchone() == (1, seen.isoformat(timespec="microseconds"))


def test_open_bar_filtered():
    now = datetime(2026, 1, 1, tzinfo=timezone.utc)
    row = [0, 0, 0, 0, 123, 0, int(now.timestamp() * 1000), 100, 1, 0, 70]
    assert not list(records("flow", "BTC", [row], now))
    assert len(list(records("flow", "BTC", [row], now + timedelta(seconds=1)))) == 1
