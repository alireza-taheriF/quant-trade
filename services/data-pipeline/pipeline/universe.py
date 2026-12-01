"""جهان کوین‌ها بدون سوگیری بقا تا جای ممکن.

فهرست امروز (apps/web/lib/coins.ts) فقط کوین‌هایی را دارد که تا امروز دوام آورده‌اند.
برای اینکه بک‌تست سال‌های قبل فقط روی «برنده‌های بعدی» اجرا نشود، نام‌های قدیمی و
کوین‌هایی که بعداً تغییر نام دادند، ادغام شدند یا افت کردند هم کاندیدا هستند، و جهان
هر ماه فقط با حجم معاملات همان زمان انتخاب می‌شود (نه رتبه امروز).
"""
from __future__ import annotations

import re
from pathlib import Path

ROOT = Path(__file__).resolve().parents[3]
STABLES = {"USDT", "USDC", "DAI", "FDUSD", "TUSD", "BUSD", "USDP", "USDE", "PYUSD", "USD1", "EUR", "AEUR"}

# نام‌های تغییریافته، ادغام‌شده یا کوین‌هایی که در ۲۰۲۲–۲۰۲۳ حجم بالا داشتند و بعداً افت کردند.
LEGACY = [
    "MATIC", "RNDR", "FTM", "AGIX", "OCEAN", "MKR", "EOS", "WAVES", "LUNC", "USTC", "KLAY", "GMT",
    "BLZ", "TRB", "LOOM", "ANT", "XEM", "BTS", "OMG", "SXP", "AMB", "CYBER", "COMBO", "MAV", "HFT",
    "HIGH", "PERP", "LINA", "KEY", "ARK", "BAKE", "DAR", "FRONT", "STMX", "SNT", "LEVER", "UNFI",
    "IDEX", "WAXP", "XVG", "ALPACA", "MDT", "ACA", "NULS", "VIDT", "OOKI", "GAL", "BETA", "REN",
]

PAIR_OVERRIDES = {"SATS": "1000SATSUSDT"}


def current_symbols() -> list[str]:
    text = (ROOT / "apps" / "web" / "lib" / "coins.ts").read_text(encoding="utf-8")
    return re.findall(r'"symbol": "([A-Z0-9]+)"', text)


def candidates() -> list[str]:
    seen: dict[str, None] = {}
    for s in current_symbols() + LEGACY:
        if s not in STABLES:
            seen.setdefault(s, None)
    return list(seen)


def pair_of(symbol: str) -> str:
    return PAIR_OVERRIDES.get(symbol, f"{symbol}USDT")
