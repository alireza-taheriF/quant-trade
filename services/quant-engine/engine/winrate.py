"""نرخ برد واقعی سیگنال‌ها از جدول اندازه‌گیری‌شده روی داده واقعی (winrate.json).

جای «دقت واقعی» قبلی را می‌گیرد که ترکیب ۵۰٪ نرخ برد و ۵۰٪ همگرایی بود و در بک‌تست
۱۳ تا ۳۹ واحد بالاتر از برد واقعی بود. این عدد یعنی: از سیگنال‌های مشابه (همان افق،
همان جهت، همان بازه قدرت امتیاز) در ۱۲ ماه اخیر، چند درصد قبل از حد ضرر به حد سود ۱
رسیدند. جدول با services/backtest/export_winrate.py به‌روز می‌شود.
"""
from __future__ import annotations

import json
from functools import lru_cache
from pathlib import Path
from typing import Optional, Tuple

PATH = Path(__file__).with_name("winrate.json")


@lru_cache(maxsize=1)
def _table() -> dict:
    return json.loads(PATH.read_text(encoding="utf-8"))


def measured_win_rate(horizon: str, direction: str, total_score: float) -> Tuple[Optional[float], int]:
    """(نرخ برد ٪، تعداد نمونه). برای سیگنال خنثی یا بازه بدون نمونه، (None, 0)."""
    if direction not in ("LONG", "SHORT"):
        return None, 0
    h = _table()["horizons"].get(horizon)
    if not h:
        return None, 0
    strength = total_score if direction == "LONG" else 100.0 - total_score
    for b in h["bins"]:
        top = b["max_strength"] >= 100  # آخرین بازه امتیاز ۱۰۰ را هم شامل می‌شود
        if b["side"] == direction and b["min_strength"] <= strength and (strength < b["max_strength"] or top):
            return b["win_rate"], int(b["n"])
    return None, 0


def table_window() -> list[str]:
    return _table()["window"]
