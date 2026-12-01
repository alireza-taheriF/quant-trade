"""Emit apps/web/lib/coins.ts with 200 sample coins. Featured rows stay exact."""

from __future__ import annotations

import json
import zlib
from pathlib import Path

FEATURED = [
    {
        "rank": 1,
        "symbol": "BTC",
        "name": "بیت‌کوین",
        "price": 92400,
        "change24h": 2.8,
        "atr": 1350,
        "backers": ["BlackRock ETF", "Fidelity", "MicroStrategy"],
        "nextUnlock": "بدون آنلاک تیم (استخراج تدریجی)",
        "scores": {"fundamental": 92, "technical": 84, "derivatives": 78, "news": 81, "sentiment": 70},
        "histAccuracy": 82,
    },
    {
        "rank": 2,
        "symbol": "ETH",
        "name": "اتریوم",
        "price": 3420,
        "change24h": 1.9,
        "atr": 78,
        "backers": ["Ethereum Foundation", "Consensys", "Paradigm"],
        "nextUnlock": "بدون آنلاک قفل‌شده",
        "scores": {"fundamental": 89, "technical": 76, "derivatives": 74, "news": 75, "sentiment": 68},
        "histAccuracy": 79,
    },
    {
        "rank": 5,
        "symbol": "SOL",
        "name": "سولانا",
        "price": 218.5,
        "change24h": 5.4,
        "atr": 8.2,
        "backers": ["a16z", "Polychain Capital", "Multicoin"],
        "nextUnlock": "۱.۲٪ در ۴۵ روز آینده",
        "scores": {"fundamental": 84, "technical": 88, "derivatives": 82, "news": 86, "sentiment": 64},
        "histAccuracy": 80,
    },
    {
        "rank": 14,
        "symbol": "LINK",
        "name": "چین‌لینک",
        "price": 24.6,
        "change24h": -1.1,
        "atr": 0.95,
        "backers": ["Framework Ventures", "SWIFT Pilot Partners"],
        "nextUnlock": "۰.۸٪ فصلی",
        "scores": {"fundamental": 90, "technical": 62, "derivatives": 58, "news": 72, "sentiment": 71},
        "histAccuracy": 76,
    },
]

PAIRS = [
    ("XRP", "ریپل"), ("BNB", "بایننس کوین"), ("USDT", "تتر"), ("DOGE", "دوج‌کوین"),
    ("ADA", "کاردانو"), ("TRX", "ترون"), ("AVAX", "آوالانچ"), ("SHIB", "شیبا"),
    ("TON", "تون‌کوین"), ("DOT", "پولکادات"), ("POL", "پالیگان"), ("BCH", "بیت‌کوین کش"),
    ("LTC", "لایت‌کوین"), ("UNI", "یونی‌سواپ"), ("ATOM", "کازماس"), ("XLM", "استلار"),
    ("NEAR", "نیر"), ("APT", "آپتوس"), ("ICP", "اینترنت کامپیوتر"), ("FIL", "فایل‌کوین"),
    ("ETC", "اتریوم کلاسیک"), ("HBAR", "هدرا"), ("VET", "وی‌چین"), ("RENDER", "رندر"),
    ("IMX", "ایمیوتبل"), ("INJ", "اینجکتیو"), ("OP", "اپتیمیزم"), ("ARB", "آربیتروم"),
    ("MKR", "میکر"), ("AAVE", "آوه"), ("GRT", "گراف"), ("STX", "استکس"),
    ("SUI", "سویی"), ("SEI", "سی"), ("TIA", "سلستیا"), ("RUNE", "ثورچین"),
    ("ALGO", "الگورند"), ("SAND", "سندباکس"), ("MANA", "دیکسنترالند"), ("AXS", "اکسی اینفینیتی"),
    ("THETA", "تتا"), ("EGLD", "مولتی‌ورس‌اکس"), ("FLOW", "فلو"), ("XTZ", "تزوس"),
    ("EOS", "ایاس"), ("KAS", "کسپا"), ("FET", "فچ"), ("GALA", "گالا"),
    ("CHZ", "چیلیز"), ("APE", "ایپ‌کوین"), ("LDO", "لیدو"), ("CRV", "کرو"),
    ("SNX", "سینتتیکس"), ("COMP", "کامپاند"), ("DYDX", "دی‌وای‌دی‌ایکس"), ("BLUR", "بلور"),
    ("PEPE", "پپه"), ("WIF", "داگ‌ویف‌هت"), ("BONK", "بونک"), ("FLOKI", "فلوکی"),
    ("JUP", "ژوپیتر"), ("WLD", "ورلدکوین"), ("STRK", "استارک‌نت"), ("PYTH", "پایث"),
    ("JTO", "جیتو"), ("ORDI", "اوردی"), ("AR", "آرویو"), ("MINA", "مینا"),
    ("ROSE", "اوسیس"), ("ZEC", "زی‌کش"), ("DASH", "دش"), ("XMR", "مونرو"),
    ("KAVA", "کاوا"), ("ZIL", "زیلیکا"), ("IOTA", "آیوتا"), ("QTUM", "کوانتوم"),
    ("WAVES", "ویوز"), ("CELO", "سلو"), ("KSM", "کوساما"), ("GLMR", "مون‌بیم"),
    ("MOVR", "مون‌ریور"), ("ANKR", "انکر"), ("SKL", "اسکیل"), ("STORJ", "استورج"),
    ("ENS", "اتریوم نیم سرویس"), ("LRC", "لوپرینگ"), ("BAT", "بت"), ("ZRX", "زیرو اکس"),
    ("SUSHI", "سوشی"), ("YFI", "یرن فایننس"), ("BAL", "بالانسر"), ("1INCH", "وان‌اینچ"),
    ("CAKE", "پنکیک‌سواپ"), ("RSR", "رزرو رایتس"), ("SXP", "سولار"), ("CTSI", "کارتزی"),
    ("BAND", "بند پروتکل"), ("TRB", "تلور"), ("API3", "ای‌پی‌آی۳"), ("UMA", "اوما"),
    ("BNT", "بنکور"), ("NMR", "نومریر"), ("OGN", "اوریجین"), ("PERP", "پرپچوال"),
    ("RLC", "آی‌اکس‌ال"), ("NKN", "ان‌کی‌ان"), ("CKB", "نرووس"), ("IOTX", "آیوتکس"),
    ("SC", "سیا"), ("DGB", "دیجی‌بایت"), ("RVN", "ریون"), ("CFX", "کانفلاکس"),
    ("KDA", "کادنا"), ("FLUX", "فلاکس"), ("WOO", "وو نتورک"), ("GMT", "استپن"),
    ("MAGIC", "مجیک"), ("HIGH", "های‌استریت"), ("HOOK", "هوکد"), ("ID", "اسپیس آی‌دی"),
    ("ARKM", "آرکم"), ("CYBER", "سایبر"), ("PENDLE", "پندل"), ("RDNT", "ریدیانت"),
    ("JOE", "تریدر جو"), ("GMX", "جی‌ام‌اکس"), ("GNS", "گینز نتورک"), ("LQTY", "لیکوئیتی"),
    ("RPL", "راکت پول"), ("SSV", "اس‌اس‌وی"), ("FXS", "فرکس شیر"), ("CVX", "کانوکس"),
    ("AURA", "آئورا"), ("SPELL", "اسپل"), ("ALCX", "آلکمیکس"), ("MASK", "مسک نتورک"),
    ("LPT", "لایوپیر"), ("AUDIO", "آدیوس"), ("AERO", "آئرودروم"), ("VELO", "ولودروم"),
    ("AEVO", "آیوو"), ("ETHFI", "اترفای"), ("ENA", "اتنا"), ("ZRO", "لیر زیرو"),
    ("SAGA", "ساگا"), ("TNSR", "تنسور"), ("OMNI", "اومنی"), ("ALT", "آلت‌لیر"),
    ("MANTA", "مانتا"), ("DYM", "دایمنشن"), ("PIXEL", "پیکسل"), ("PORTAL", "پورتال"),
    ("AXL", "اکسلار"), ("METIS", "متیس"), ("OSMO", "اوسموسیس"), ("AKT", "آکاش"),
    ("NTRN", "نوترون"), ("W", "ورم‌هول"), ("LISTA", "لیستا"), ("BB", "باونس‌بیت"),
    ("IO", "آی‌او نت"), ("REZ", "رنزو"), ("QNT", "کوانت"), ("GNO", "گنوسیس"),
    ("XEC", "ای‌کش"), ("KNC", "کایبر"), ("ONT", "آنتولوژی"), ("ICX", "آیکون"),
    ("ZEN", "هورایزن"), ("BTT", "بیت‌تورنت"), ("JASMY", "جس‌مای"), ("HOT", "هولو"),
    ("WIN", "وینک"), ("TFUEL", "تتا فیول"), ("CHR", "کرومیا"), ("C98", "کوین ۹۸"),
    ("ACH", "آلکمی پی"), ("BICO", "بایکونومی"), ("PRIME", "ایچلون پرایم"), ("ASTR", "آستار"),
    ("CFG", "سنتریفیوژ"), ("PAXG", "پکس گلد"), ("TWT", "تراست ولت"), ("NEXO", "نکسو"),
    ("ILV", "ایلوویوم"), ("YGG", "ییلد گیلد"), ("SUPER", "سوپرورس"), ("RARE", "سوپرریر"),
    ("TRU", "ترو فای"), ("MLN", "آنزیم"), ("REQ", "ریکوئست"), ("DENT", "دنت"),
    ("STMX", "استورم‌ایکس"), ("XVG", "ورج"), ("SYS", "سیس‌کوین"), ("XVS", "ونوس"),
]

VCS = [
    "a16z", "Paradigm", "Polychain", "Multicoin", "Pantera",
    "Coinbase Ventures", "Binance Labs", "Framework", "Dragonfly", "Jump Crypto",
]
UNLOCKS = [
    "بدون آنلاک قفل‌شده در ۹۰ روز آینده",
    "۰.۴٪ در ۳۰ روز آینده",
    "۱.۱٪ در ۶۰ روز آینده",
    "۲.۰٪ در ۹۰ روز آینده",
    "آزادسازی خطی ماهانه",
]


def crc(text: str) -> int:
    return zlib.crc32(text.encode()) & 0xFFFFFFFF


def synth(rank: int, symbol: str, name: str) -> dict:
    h = crc(symbol)
    if symbol in {"USDT"}:
        price, change, atr = 1.0, 0.01, 0.0008
        scores = {"fundamental": 50, "technical": 50, "derivatives": 50, "news": 50, "sentiment": 50}
        hist = 70
        backers = ["Tether", "Cantor"]
        unlock = "استیبل‌کوین؛ بدون برنامه آنلاک"
    else:
        exponent = (h % 650) / 100
        price = 10 ** (exponent - 2.2)
        if price >= 100:
            price = round(price, 2)
        elif price >= 1:
            price = round(price, 4)
        elif price >= 0.01:
            price = round(price, 6)
        else:
            price = round(price, 8)
        change = round(((h % 1800) - 800) / 100, 2)
        atr = round(max(price * (0.012 + (h % 40) / 1000), 10 ** (-8)), 8)
        scores = {
            "fundamental": 28 + (crc(symbol + ":f") % 67),
            "technical": 28 + (crc(symbol + ":t") % 67),
            "derivatives": 28 + (crc(symbol + ":d") % 67),
            "news": 28 + (crc(symbol + ":n") % 67),
            "sentiment": 28 + (crc(symbol + ":s") % 67),
        }
        hist = 58 + (h % 32)
        backers = [VCS[h % len(VCS)], VCS[(h // 7) % len(VCS)]]
        if backers[0] == backers[1]:
            backers[1] = VCS[(h + 3) % len(VCS)]
        unlock = UNLOCKS[h % len(UNLOCKS)]
    return {
        "rank": rank,
        "symbol": symbol,
        "name": name,
        "price": price,
        "change24h": change,
        "atr": atr,
        "backers": backers,
        "nextUnlock": unlock,
        "scores": scores,
        "histAccuracy": hist,
    }


def main() -> None:
    symbols = [row["symbol"] for row in FEATURED] + [s for s, _ in PAIRS]
    if len(PAIRS) != 196:
        raise SystemExit(f"expected 196 extra coins, got {len(PAIRS)}")
    if len(set(symbols)) != 200:
        dupes = sorted({s for s in symbols if symbols.count(s) > 1})
        raise SystemExit(f"duplicate or short symbol list: {dupes}")

    taken = {row["rank"] for row in FEATURED}
    free = [r for r in range(1, 201) if r not in taken]
    coins = list(FEATURED)
    for rank, (symbol, name) in zip(free, PAIRS):
        coins.append(synth(rank, symbol, name))
    coins.sort(key=lambda row: row["rank"])
    if [c["rank"] for c in coins] != list(range(1, 201)):
        raise SystemExit("ranks are not 1..200")

    out = Path(__file__).resolve().parents[1] / "lib" / "coins.ts"
    out.parent.mkdir(parents=True, exist_ok=True)
    body = json.dumps(coins, ensure_ascii=False, indent=2)
    out.write_text(
        "export interface CoinScores {\n"
        "  fundamental: number;\n"
        "  technical: number;\n"
        "  derivatives: number;\n"
        "  news: number;\n"
        "  sentiment: number;\n"
        "}\n\n"
        "export interface CoinRow {\n"
        "  rank: number;\n"
        "  symbol: string;\n"
        "  name: string;\n"
        "  price: number;\n"
        "  change24h: number;\n"
        "  atr: number;\n"
        "  backers: string[];\n"
        "  nextUnlock: string;\n"
        "  scores: CoinScores;\n"
        "  histAccuracy: number;\n"
        "}\n\n"
        "/** نمونهٔ ۲۰۰ کوین. قیمت‌ها زنده نیستند و فقط برای داشبورد نمایشی‌اند. */\n"
        f"export const SAMPLE_COINS: CoinRow[] = {body};\n\n"
        "if (SAMPLE_COINS.length !== 200) {\n"
        '  throw new Error("SAMPLE_COINS must contain 200 rows");\n'
        "}\n",
        encoding="utf-8",
    )
    print(f"wrote {out} ({len(coins)} coins)")


if __name__ == "__main__":
    main()
