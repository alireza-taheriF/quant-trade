"""Emit apps/web/lib/coins.ts: the 200-coin analysis universe.

- Stablecoins are excluded: a signal on USDT/USDC means nothing.
- Prices are reference levels only. The web app replaces price and 24h change
  with live CoinGecko data through /api/market whenever it is reachable.
- Backers are listed only where the lead investors are public and well known;
  otherwise the list is empty and the UI says "no VC data".
- unlock30d is the share of total supply scheduled to unlock in the next 30 days.
  These are sample estimates until the RootData / CryptoRank feed is connected.
Run: python3 apps/web/scripts/generate_coins.py
"""

from __future__ import annotations

import json
import math
import zlib
from pathlib import Path

# symbol, Persian name, reference price (USD), category, backers, unlock kind, unlock30d %
# unlock kind: NONE = no locked supply, LINEAR = continuous emission/vesting, CLIFF = scheduled unlocks
C = [
    ("BTC", "بیت‌کوین", 92000, "L1", ["BlackRock IBIT", "Fidelity", "Strategy"], "NONE", 0),
    ("ETH", "اتریوم", 3100, "L1", ["Ethereum Foundation", "Consensys"], "NONE", 0),
    ("XRP", "ریپل", 2.1, "Payments", ["a16z", "Google Ventures"], "LINEAR", 1.0),
    ("BNB", "بی‌ان‌بی", 880, "Exchange", ["Binance"], "NONE", 0),
    ("SOL", "سولانا", 140, "L1", ["Multicoin", "a16z", "Polychain"], "LINEAR", 0.4),
    ("DOGE", "دوج‌کوین", 0.15, "Meme", [], "NONE", 0),
    ("TRX", "ترون", 0.28, "L1", [], "NONE", 0),
    ("ADA", "کاردانو", 0.42, "L1", [], "LINEAR", 0.1),
    ("HYPE", "هایپرلیکوئید", 33, "DeFi", [], "CLIFF", 1.2),
    ("LINK", "چین‌لینک", 13, "Oracle", ["Framework"], "LINEAR", 0.9),
    ("XLM", "استلار", 0.24, "Payments", ["Stripe"], "NONE", 0),
    ("BCH", "بیت‌کوین کش", 520, "Payments", [], "NONE", 0),
    ("SUI", "سویی", 1.6, "L1", ["a16z", "Jump Crypto", "Binance Labs"], "CLIFF", 1.5),
    ("AVAX", "آوالانچ", 14, "L1", ["Polychain", "Galaxy"], "CLIFF", 0.4),
    ("LTC", "لایت‌کوین", 85, "Payments", [], "NONE", 0),
    ("HBAR", "هدرا", 0.14, "L1", ["Google (Council)", "IBM (Council)"], "LINEAR", 0.3),
    ("TON", "تون‌کوین", 1.6, "L1", [], "CLIFF", 0.6),
    ("SHIB", "شیبا اینو", 0.0000085, "Meme", [], "NONE", 0),
    ("DOT", "پولکادات", 2.3, "L0", ["Polychain", "Pantera"], "LINEAR", 0.7),
    ("UNI", "یونی‌سواپ", 6.2, "DeFi", ["a16z", "Paradigm"], "LINEAR", 0.2),
    ("XMR", "مونرو", 380, "Privacy", [], "LINEAR", 0.05),
    ("AAVE", "آوه", 180, "DeFi", ["Framework", "Blockchain Capital"], "NONE", 0),
    ("PEPE", "پپه", 0.0000045, "Meme", [], "NONE", 0),
    ("NEAR", "نیر", 1.8, "L1", ["a16z", "Pantera"], "LINEAR", 0.4),
    ("ZEC", "زی‌کش", 450, "Privacy", ["Pantera", "DCG"], "LINEAR", 0.3),
    ("APT", "آپتوس", 2.2, "L1", ["a16z", "Jump Crypto", "Multicoin"], "CLIFF", 1.0),
    ("ICP", "اینترنت کامپیوتر", 3.8, "L1", ["a16z", "Polychain"], "LINEAR", 0.3),
    ("ETC", "اتریوم کلاسیک", 13.5, "L1", ["DCG"], "NONE", 0),
    ("ENA", "اتنا", 0.25, "DeFi", ["Dragonfly", "Maelstrom"], "CLIFF", 2.4),
    ("ONDO", "اوندو", 0.48, "RWA", ["Founders Fund", "Pantera"], "CLIFF", 0.0),
    ("TAO", "بیتنسور", 280, "AI", ["Polychain", "DCG"], "LINEAR", 0.5),
    ("POL", "پالیگان", 0.14, "L2", ["Sequoia India", "SoftBank"], "LINEAR", 0.2),
    ("WLD", "ورلدکوین", 0.6, "AI", ["a16z", "Blockchain Capital"], "CLIFF", 2.1),
    ("ARB", "آربیتروم", 0.21, "L2", ["Lightspeed", "Pantera"], "CLIFF", 0.9),
    ("RENDER", "رندر", 1.6, "AI", ["Multicoin"], "LINEAR", 0.2),
    ("FET", "فچ (ASI)", 0.25, "AI", ["DWF Labs"], "LINEAR", 0.3),
    ("ALGO", "الگوراند", 0.14, "L1", ["Union Square Ventures"], "LINEAR", 0.2),
    ("FIL", "فایل‌کوین", 1.6, "Storage", ["Sequoia", "a16z"], "LINEAR", 0.6),
    ("ATOM", "کازماس", 2.4, "L0", ["Paradigm"], "LINEAR", 0.6),
    ("VET", "وی‌چین", 0.013, "L1", [], "NONE", 0),
    ("KAS", "کسپا", 0.05, "L1", ["Polychain"], "LINEAR", 0.4),
    ("OP", "اپتیمیزم", 0.33, "L2", ["a16z", "Paradigm"], "CLIFF", 0.7),
    ("JUP", "ژوپیتر", 0.25, "DeFi", [], "CLIFF", 1.0),
    ("INJ", "اینجکتیو", 5.6, "DeFi", ["Binance Labs", "Pantera"], "NONE", 0),
    ("SEI", "سی", 0.15, "L1", ["Jump Crypto", "Multicoin"], "CLIFF", 1.6),
    ("TIA", "سلستیا", 0.65, "Infra", ["Polychain", "Placeholder"], "CLIFF", 1.9),
    ("IMX", "ایمیوتبل", 0.33, "Gaming", ["Coinbase Ventures", "Animoca Brands"], "CLIFF", 0.6),
    ("STX", "استکس", 0.3, "L2", ["Union Square Ventures", "Winklevoss Capital"], "LINEAR", 0.3),
    ("GRT", "گراف", 0.045, "Infra", ["Multicoin", "Framework", "Coinbase Ventures"], "LINEAR", 0.2),
    ("BONK", "بونک", 0.0000095, "Meme", [], "LINEAR", 0.3),
    ("PYTH", "پایت", 0.07, "Oracle", ["Jump Crypto"], "CLIFF", 0.0),
    ("CRV", "کرو", 0.38, "DeFi", [], "LINEAR", 0.4),
    ("LDO", "لیدو", 0.6, "LSD", ["Paradigm", "Dragonfly"], "NONE", 0),
    ("QNT", "کوانت", 75, "Infra", [], "NONE", 0),
    ("WIF", "دوگ‌ویف‌هت", 0.38, "Meme", [], "NONE", 0),
    ("FLOKI", "فلوکی", 0.00005, "Meme", [], "LINEAR", 0.1),
    ("TRUMP", "آفیشال ترامپ", 5.8, "Meme", [], "CLIFF", 2.5),
    ("PENGU", "پاجی پنگوئن", 0.011, "Meme", [], "CLIFF", 0.8),
    ("SAND", "سندباکس", 0.15, "Gaming", ["Animoca Brands", "SoftBank"], "LINEAR", 0.4),
    ("MANA", "دیسنترالند", 0.15, "Gaming", ["DCG"], "NONE", 0),
    ("AXS", "اکسی اینفینیتی", 1.0, "Gaming", ["a16z", "Paradigm"], "LINEAR", 0.5),
    ("GALA", "گالا", 0.008, "Gaming", [], "LINEAR", 0.6),
    ("APE", "ایپ‌کوین", 0.3, "Gaming", ["a16z", "Animoca Brands"], "LINEAR", 0.9),
    ("CHZ", "چیلیز", 0.035, "Fan", [], "NONE", 0),
    ("FLOW", "فلو", 0.2, "L1", ["a16z", "Union Square Ventures"], "LINEAR", 0.4),
    ("EGLD", "مالتی‌ورس‌ایکس", 7, "L1", ["Binance Labs"], "LINEAR", 0.4),
    ("THETA", "تتا", 0.35, "Infra", ["Samsung Next"], "NONE", 0),
    ("XTZ", "تزوس", 0.5, "L1", ["Polychain"], "LINEAR", 0.3),
    ("NEO", "نئو", 4, "L1", [], "NONE", 0),
    ("IOTA", "آیوتا", 0.1, "L1", [], "LINEAR", 0.3),
    ("KAIA", "کایا", 0.08, "L1", ["Kakao", "LINE"], "LINEAR", 0.2),
    ("RUNE", "ثورچین", 0.6, "DeFi", ["Multicoin"], "NONE", 0),
    ("SNX", "سینتتیکس", 0.5, "DeFi", ["Framework", "Paradigm"], "NONE", 0),
    ("COMP", "کامپاند", 25, "DeFi", ["a16z", "Polychain"], "NONE", 0),
    ("CAKE", "پنکیک‌سواپ", 2.2, "DeFi", [], "LINEAR", 0.4),
    ("1INCH", "وان‌اینچ", 0.17, "DeFi", ["Pantera", "Binance Labs"], "NONE", 0),
    ("SUSHI", "سوشی", 0.4, "DeFi", [], "LINEAR", 0.2),
    ("YFI", "یرن فایننس", 3800, "DeFi", [], "NONE", 0),
    ("ZRO", "لیرزیرو", 1.3, "Infra", ["a16z", "Sequoia"], "CLIFF", 2.3),
    ("STRK", "استارک‌نت", 0.12, "L2", ["Paradigm", "Sequoia"], "CLIFF", 1.3),
    ("ZK", "زی‌کی‌سینک", 0.04, "L2", ["Dragonfly", "Blockchain Capital"], "CLIFF", 1.7),
    ("MNT", "منتل", 1.2, "L2", ["Bybit"], "NONE", 0),
    ("BLUR", "بلور", 0.04, "NFT", ["Paradigm"], "CLIFF", 0.9),
    ("DYDX", "دی‌وای‌دی‌ایکس", 0.25, "DeFi", ["a16z", "Paradigm"], "CLIFF", 0.8),
    ("GMX", "جی‌ام‌ایکس", 9, "DeFi", [], "NONE", 0),
    ("JTO", "جیتو", 0.45, "LSD", ["Multicoin", "Framework"], "CLIFF", 1.1),
    ("RAY", "ریدیوم", 1.1, "DeFi", [], "NONE", 0),
    ("PENDLE", "پندل", 2.6, "DeFi", ["Binance Labs", "Mechanism"], "LINEAR", 0.5),
    ("ETHFI", "اتر.فای", 0.75, "LSD", ["North Island Ventures"], "CLIFF", 1.4),
    ("EIGEN", "آیگن‌لیر", 0.5, "Infra", ["a16z", "Polychain"], "CLIFF", 2.0),
    ("W", "ورم‌هول", 0.05, "Infra", ["Jump Crypto"], "CLIFF", 1.3),
    ("AEVO", "ایوو", 0.05, "DeFi", ["Paradigm"], "CLIFF", 1.5),
    ("PIXEL", "پیکسلز", 0.012, "Gaming", ["Animoca Brands"], "CLIFF", 2.0),
    ("PORTAL", "پورتال", 0.025, "Gaming", ["Binance Labs"], "CLIFF", 2.2),
    ("MANTA", "مانتا", 0.1, "L2", ["Polychain", "Binance Labs"], "CLIFF", 1.6),
    ("DYM", "دایمنشن", 0.1, "Infra", ["Big Brain Holdings"], "CLIFF", 1.8),
    ("ALT", "آلت‌لیر", 0.015, "Infra", ["Polychain", "Binance Labs"], "CLIFF", 2.6),
    ("AXL", "اکسلار", 0.15, "Infra", ["Dragonfly", "Polychain"], "LINEAR", 0.6),
    ("METIS", "متیس", 8, "L2", [], "LINEAR", 0.5),
    ("OSMO", "اوسموسیس", 0.1, "DeFi", ["Paradigm"], "LINEAR", 0.4),
    ("AKT", "آکاش", 0.6, "AI", [], "LINEAR", 0.4),
    ("AR", "آرویو", 4.5, "Storage", ["a16z", "Union Square Ventures"], "NONE", 0),
    ("ARKM", "آرکام", 0.25, "AI", ["Founders Fund"], "CLIFF", 1.5),
    ("VIRTUAL", "ویرچوالز", 0.9, "AI", [], "NONE", 0),
    ("AIXBT", "ای‌آی‌ایکس‌بی‌تی", 0.06, "AI", [], "NONE", 0),
    ("GRASS", "گرس", 0.4, "AI", ["Polychain", "Hack VC"], "CLIFF", 1.9),
    ("IO", "آی‌او.نت", 0.2, "AI", ["Multicoin", "Hack VC"], "CLIFF", 1.6),
    ("ATH", "ایتر", 0.015, "AI", [], "CLIFF", 2.0),
    ("NEIRO", "نیرو", 0.00015, "Meme", [], "NONE", 0),
    ("POPCAT", "پاپ‌کت", 0.12, "Meme", [], "NONE", 0),
    ("MEW", "کت این داگز ورلد", 0.0015, "Meme", [], "NONE", 0),
    ("BOME", "بوک آو میم", 0.0009, "Meme", [], "NONE", 0),
    ("BRETT", "برت", 0.025, "Meme", [], "NONE", 0),
    ("TURBO", "توربو", 0.0022, "Meme", [], "NONE", 0),
    ("DOGS", "داگز", 0.00005, "Meme", [], "NONE", 0),
    ("NOT", "نات‌کوین", 0.0009, "Gaming", [], "NONE", 0),
    ("CATI", "کتیزن", 0.08, "Gaming", [], "CLIFF", 1.5),
    ("HMSTR", "همستر کامبت", 0.0003, "Gaming", [], "CLIFF", 1.0),
    ("MEME", "میم‌لند", 0.0015, "Meme", [], "CLIFF", 1.2),
    ("PEOPLE", "کانستیتوشن داو", 0.012, "Meme", [], "NONE", 0),
    ("ORDI", "اوردی", 4.5, "BTCFi", [], "NONE", 0),
    ("SATS", "ساتس (1000)", 0.00000002, "BTCFi", [], "NONE", 0),
    ("CORE", "کور", 0.3, "BTCFi", [], "LINEAR", 0.5),
    ("CFX", "کانفلاکس", 0.08, "L1", [], "LINEAR", 0.4),
    ("ROSE", "اوسیس", 0.017, "Privacy", ["a16z", "Pantera"], "LINEAR", 0.3),
    ("KSM", "کوزاما", 9, "L0", [], "LINEAR", 0.3),
    ("GLMR", "مون‌بیم", 0.03, "L1", ["Binance Labs"], "LINEAR", 0.4),
    ("ASTR", "استار", 0.015, "L1", ["Binance Labs"], "LINEAR", 0.4),
    ("MINA", "مینا", 0.12, "L1", ["Polychain", "Coinbase Ventures"], "LINEAR", 0.4),
    ("CELO", "سلو", 0.17, "L2", ["a16z", "Polychain"], "LINEAR", 0.3),
    ("KAVA", "کاوا", 0.12, "L1", [], "NONE", 0),
    ("IOTX", "آیوتکس", 0.012, "DePIN", [], "NONE", 0),
    ("ANKR", "انکر", 0.009, "Infra", [], "NONE", 0),
    ("SKL", "اسکیل", 0.012, "L2", ["Multicoin"], "LINEAR", 0.6),
    ("STORJ", "استورج", 0.15, "Storage", [], "LINEAR", 0.4),
    ("LPT", "لایوپیر", 3.5, "AI", ["Coinbase Ventures"], "LINEAR", 0.2),
    ("API3", "ای‌پی‌آی‌تری", 0.6, "Oracle", [], "LINEAR", 0.3),
    ("BAND", "بند پروتکل", 0.4, "Oracle", ["Sequoia"], "NONE", 0),
    ("UMA", "یوما", 0.8, "Oracle", [], "NONE", 0),
    ("LRC", "لوپرینگ", 0.06, "L2", [], "NONE", 0),
    ("ENS", "ای‌ان‌اس", 10, "Infra", [], "LINEAR", 0.5),
    ("SSV", "اس‌اس‌وی", 4, "LSD", [], "LINEAR", 0.5),
    ("RPL", "راکت پول", 2.5, "LSD", [], "LINEAR", 0.4),
    ("LQTY", "لیکوئیتی", 0.5, "DeFi", ["Pantera"], "NONE", 0),
    ("CVX", "کانوکس", 2, "DeFi", [], "NONE", 0),
    ("BAL", "بالانسر", 0.8, "DeFi", [], "LINEAR", 0.3),
    ("ZRX", "زیرو‌ایکس", 0.15, "DeFi", ["Pantera", "Polychain"], "NONE", 0),
    ("BAT", "بت", 0.18, "Infra", [], "NONE", 0),
    ("MASK", "ماسک نتورک", 0.6, "Social", ["Binance Labs"], "LINEAR", 0.5),
    ("TWT", "تراست ولت", 0.9, "Wallet", ["Binance"], "NONE", 0),
    ("RSR", "ریزرو رایتس", 0.004, "RWA", ["Coinbase Ventures"], "LINEAR", 0.5),
    ("ZEN", "هورایزن", 9, "L1", [], "LINEAR", 0.2),
    ("QTUM", "کوانتوم", 1.8, "L1", [], "NONE", 0),
    ("JASMY", "جسمی", 0.009, "DePIN", [], "LINEAR", 0.4),
    ("CKB", "نروس", 0.0028, "L1", ["Polychain", "Sequoia China"], "LINEAR", 0.3),
    ("AUDIO", "آدیوس", 0.04, "Social", ["General Catalyst", "Pantera"], "NONE", 0),
    ("ENJ", "انجین", 0.04, "Gaming", [], "NONE", 0),
    ("ILV", "ایلوویوم", 9, "Gaming", ["Framework"], "LINEAR", 0.7),
    ("YGG", "ییلد گیلد گیمز", 0.1, "Gaming", ["a16z"], "LINEAR", 0.8),
    ("MAGIC", "مجیک", 0.12, "Gaming", [], "LINEAR", 0.6),
    ("PRIME", "اکو پرایم", 1, "Gaming", [], "CLIFF", 1.0),
    ("BIGTIME", "بیگ تایم", 0.03, "Gaming", [], "LINEAR", 1.0),
    ("GMT", "استپن", 0.02, "Gaming", ["Binance Labs", "Sequoia China"], "LINEAR", 0.5),
    ("STG", "استارگیت", 0.15, "Infra", [], "NONE", 0),
    ("ID", "اسپیس آی‌دی", 0.1, "Infra", ["Binance Labs"], "CLIFF", 1.4),
    ("EDU", "اپن کمپس", 0.13, "Social", ["Binance Labs"], "CLIFF", 1.3),
    ("CYBER", "سایبر", 0.9, "Social", ["Binance Labs", "Animoca Brands"], "CLIFF", 1.5),
    ("XAI", "ایکس‌ای‌آی", 0.03, "Gaming", [], "CLIFF", 2.0),
    ("RDNT", "رادیانت", 0.015, "DeFi", ["Binance Labs"], "LINEAR", 0.7),
    ("WOO", "وو", 0.03, "Exchange", [], "LINEAR", 0.4),
    ("TNSR", "تنسور", 0.1, "NFT", ["Placeholder"], "CLIFF", 1.8),
    ("SAGA", "ساگا", 0.1, "Infra", ["Placeholder", "Samsung Next"], "CLIFF", 2.0),
    ("REZ", "رنزو", 0.008, "LSD", ["Binance Labs"], "CLIFF", 2.1),
    ("BB", "بونس‌بیت", 0.08, "BTCFi", ["Binance Labs"], "CLIFF", 1.9),
    ("LISTA", "لیستا", 0.2, "LSD", ["Binance Labs"], "CLIFF", 1.2),
    ("MOVE", "موومنت", 0.06, "L2", ["Polychain"], "CLIFF", 2.4),
    ("ME", "مجیک ادن", 0.4, "NFT", ["Paradigm"], "CLIFF", 2.0),
    ("USUAL", "یوژوال", 0.03, "RWA", [], "CLIFF", 2.6),
    ("VANA", "وانا", 3, "AI", ["Paradigm", "Polychain"], "CLIFF", 1.7),
    ("BIO", "بیو پروتکل", 0.06, "DeSci", ["Binance Labs"], "CLIFF", 1.8),
    ("S", "سونیک", 0.1, "L1", [], "LINEAR", 0.6),
    ("BERA", "براچین", 1.0, "L1", ["Polychain", "Framework"], "CLIFF", 2.6),
    ("IP", "استوری", 3.5, "Infra", ["a16z", "Polychain"], "CLIFF", 2.2),
    ("KAITO", "کایتو", 0.9, "AI", ["Dragonfly", "Sequoia"], "CLIFF", 1.9),
    ("LAYER", "سولیر", 0.25, "Infra", ["Polychain"], "CLIFF", 2.0),
    ("INIT", "اینیشیا", 0.13, "Infra", ["Delphi Digital"], "CLIFF", 2.1),
    ("PLUME", "پلوم", 0.03, "RWA", ["Galaxy", "Haun Ventures"], "CLIFF", 2.3),
    ("WLFI", "ورلد لیبرتی", 0.15, "DeFi", [], "CLIFF", 0.0),
    ("ASTER", "استر", 1.1, "DeFi", ["YZi Labs"], "CLIFF", 1.5),
    ("LINEA", "لینیا", 0.012, "L2", ["Consensys"], "CLIFF", 2.7),
    ("XPL", "پلازما", 0.25, "L1", ["Founders Fund", "Framework", "Bitfinex"], "CLIFF", 1.0),
    ("XDC", "ایکس‌دی‌سی", 0.05, "RWA", [], "NONE", 0),
    ("FLR", "فلر", 0.013, "Oracle", [], "LINEAR", 0.6),
    ("AERO", "ایرودروم", 0.7, "DeFi", [], "LINEAR", 1.0),
    ("SKY", "اسکای (میکر)", 0.06, "DeFi", ["a16z", "Paradigm"], "NONE", 0),
    ("MORPHO", "مورفو", 1.6, "DeFi", ["a16z", "Variant"], "CLIFF", 1.0),
    ("SYRUP", "میپل", 0.4, "RWA", [], "LINEAR", 0.3),
    ("NEXO", "نکسو", 1.1, "CeFi", [], "NONE", 0),
    ("CRO", "کرونوس", 0.11, "Exchange", [], "LINEAR", 0.5),
    ("DASH", "دش", 45, "Payments", [], "LINEAR", 0.3),
]

STABLE = {"USDT", "USDC", "DAI", "FDUSD", "USDE", "TUSD", "PYUSD", "USD1"}

TIER1 = {"a16z", "Paradigm", "Polychain", "Sequoia", "Multicoin", "Pantera", "Framework", "Founders Fund",
         "Jump Crypto", "Dragonfly", "Coinbase Ventures", "Binance Labs", "YZi Labs", "BlackRock IBIT", "Fidelity"}

DAILY_VOL = {
    "L1": 0.048, "L0": 0.05, "L2": 0.058, "DeFi": 0.06, "Meme": 0.085, "AI": 0.07, "Gaming": 0.068,
    "Infra": 0.062, "Oracle": 0.055, "Payments": 0.045, "Privacy": 0.055, "Exchange": 0.035, "RWA": 0.06,
    "Storage": 0.058, "LSD": 0.06, "NFT": 0.07, "BTCFi": 0.07, "DePIN": 0.062, "Social": 0.065, "Fan": 0.055,
    "Wallet": 0.05, "CeFi": 0.045, "DeSci": 0.075,
}


def unlock_text(kind: str, pct: float) -> str:
    fa = str.maketrans("0123456789.", "۰۱۲۳۴۵۶۷۸۹٫")
    if kind == "NONE":
        return "بدون عرضه قفل‌شده"
    if kind == "LINEAR":
        return f"آزادسازی خطی؛ حدود {format(pct, '.1f').translate(fa)}٪ در ۳۰ روز"
    if pct <= 0:
        return "آنلاک بعدی بیش از ۳۰ روز دیگر"
    return f"آنلاک {format(pct, '.1f').translate(fa)}٪ از عرضه در ۳۰ روز آینده"


def fundamental(rank: int, cat: str, backers: list[str], kind: str, pct: float) -> float:
    score = 78 - 22 * math.log10(rank)  # رتبه بازار: ۱ → ۷۸، ۲۰۰ → ۲۷
    score += 6 * min(3, sum(b in TIER1 for b in backers))
    score += 3 if backers else 0
    score -= 9 * pct  # فشار عرضه: هر ۱٪ آنلاک ۳۰ روزه ۹ امتیاز
    score -= 10 if cat == "Meme" else 0
    score += 6 if kind == "NONE" else 0
    return round(max(5.0, min(98.0, score)), 1)


def main() -> None:
    syms = [c[0] for c in C]
    assert len(syms) == len(set(syms)), "duplicate symbol"
    assert not STABLE & set(syms), "stablecoin in universe"
    assert len(C) == 200, f"need 200 coins, have {len(C)}"
    rows = []
    for i, (sym, name, price, cat, backers, kind, pct) in enumerate(C, start=1):
        seed = zlib.crc32(sym.encode())
        vol = DAILY_VOL[cat] * (0.85 + (seed % 30) / 100)
        rows.append({
            "rank": i,
            "symbol": sym,
            "name": name,
            "category": cat,
            "price": price,
            "change24h": round(((seed % 1700) / 100 - 7.5) * vol / 0.06, 2),
            "atr": float(f"{price * vol:.6g}"),
            "backers": backers,
            "unlockKind": kind,
            "unlock30dPct": pct,
            "nextUnlock": unlock_text(kind, pct),
            "fundamental": fundamental(i, cat, backers, kind, pct),
        })
    out = Path(__file__).resolve().parents[1] / "lib" / "coins.ts"
    body = json.dumps(rows, ensure_ascii=False, indent=1)
    out.write_text(
        "// ساخته‌شده با scripts/generate_coins.py — دستی ویرایش نکنید.\n"
        "// قیمت‌ها مرجع‌اند و با /api/market (CoinGecko) جایگزین می‌شوند.\n"
        "// آنلاک‌ها برآورد نمونه‌اند تا فید RootData/CryptoRank وصل شود.\n\n"
        "export type UnlockKind = \"NONE\" | \"LINEAR\" | \"CLIFF\";\n\n"
        "export interface CoinMeta {\n"
        "  rank: number;\n  symbol: string;\n  name: string;\n  category: string;\n  price: number;\n"
        "  change24h: number;\n  atr: number;\n  backers: string[];\n  unlockKind: UnlockKind;\n"
        "  unlock30dPct: number;\n  nextUnlock: string;\n  fundamental: number;\n}\n\n"
        f"export const COINS: CoinMeta[] = {body};\n",
        encoding="utf-8",
    )
    print(f"wrote {len(rows)} coins → {out}")


if __name__ == "__main__":
    main()
