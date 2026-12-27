"""Reconstruct the dataset only when the exact expected SHA-256 matches."""

from pathlib import Path
from concurrent.futures import ThreadPoolExecutor
import re, sys, json, hashlib, requests


def fetch(root, manifest):
    def one(pair):
        name, digest = pair
        f = Path(name).name
        if not re.fullmatch(r"(BTC|SOL|ETH)USDT-1h-20\d\d-\d\d(-\d\d)?\.zip", f):
            raise ValueError(f)
        symbol = f.split("-")[0]
        layer = "daily" if f.count("-") == 4 else "monthly"
        dest = root / ("bars" if name.startswith("bars/") else "newbars") / f
        dest.parent.mkdir(parents=True, exist_ok=True)
        if dest.exists():
            blob = dest.read_bytes()
        else:
            url = (
                f"https://data.binance.vision/data/spot/{layer}/klines/{symbol}/1h/{f}"
            )
            r = requests.get(url, timeout=60)
            r.raise_for_status()
            blob = r.content
        if hashlib.sha256(blob).hexdigest() != digest:
            raise ValueError(f)
        dest.write_bytes(blob)
        Path(str(dest) + ".CHECKSUM").write_text(digest + "  " + f)

    with ThreadPoolExecutor(5) as pool:
        list(pool.map(one, json.loads(manifest.read_text()).items()))


if __name__ == "__main__":
    fetch(*map(Path, sys.argv[1:3]))
