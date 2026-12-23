"""Build a fresh public Binance snapshot for research70. No credentials required."""
import argparse
from datetime import datetime, timezone
import json
from pathlib import Path
from urllib.parse import urlencode
from urllib.request import urlopen


def get(endpoint, year, month, **params):
    start = datetime(year, month, 1, tzinfo=timezone.utc)
    query = urlencode(dict(**params, startTime=int(start.timestamp()*1000), limit=1000))
    with urlopen(f"{endpoint}?{query}", timeout=30) as response:
        rows = json.load(response)
    if not isinstance(rows, list):
        raise ValueError("Unexpected API response")
    return rows


def download(root):
    spec = json.loads(Path(__file__).with_name("paper_vt20.json").read_text())
    (root / "data").mkdir(parents=True, exist_ok=True)
    for symbol in spec["strategy"]["symbols_frozen"]:
        path = root / "data" / f"{symbol}.json"
        if path.exists():
            continue
        rows = []
        for year in (2020, 2022, 2024, 2026):
            rows.extend(get("https://data-api.binance.vision/api/v3/klines", year, 1,
                            symbol=symbol+"USDT", interval="1d"))
        if not rows:
            raise ValueError(f"No candles for {symbol}")
        path.write_text(json.dumps(rows))
    funding = root / "funding.json"
    if not funding.exists():
        rows = []
        for year in range(2020, 2027):
            for month in (1, 7):
                rows.extend(get("https://fapi.binance.com/fapi/v1/fundingRate",
                                year, month, symbol="BTCUSDT"))
        funding.write_text(json.dumps(rows))


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("snapshot", type=Path)
    download(parser.parse_args().snapshot)
