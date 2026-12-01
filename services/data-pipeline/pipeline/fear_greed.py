"""تاریخچه کامل شاخص ترس و طمع از alternative.me (روزانه، از ۲۰۱۸)."""
from __future__ import annotations

import json

import httpx
import pandas as pd

from .binance_archive import DATA_DIR

URL = "https://api.alternative.me/fng/?limit=0&format=json"


def load_fear_greed(refresh: bool = False) -> pd.Series:
    """مقدار هر روز با برچسب زمانی 00:00 UTC همان روز.

    مقدار روز D از داده روز D-1 ساخته می‌شود و حوالی 00:00 UTC منتشر می‌شود؛
    مصرف‌کننده برای نبود نگاه به آینده فقط مقدار روزهای <= تاریخ تصمیم را بخواند.
    """
    path = DATA_DIR / "raw" / "fear_greed.json"
    if refresh or not path.exists():
        path.parent.mkdir(parents=True, exist_ok=True)
        r = httpx.get(URL, timeout=30)
        r.raise_for_status()
        path.write_text(r.text, encoding="utf-8")
    rows = json.loads(path.read_text(encoding="utf-8"))["data"]
    s = pd.Series(
        [float(x["value"]) for x in rows],
        index=pd.to_datetime([int(x["timestamp"]) for x in rows], unit="s", utc=True),
        name="fear_greed",
    )
    return s.sort_index()
