// ساخته‌شده با scripts/generate_coins.py — دستی ویرایش نکنید.
// قیمت‌ها مرجع‌اند و با /api/market (CoinGecko) جایگزین می‌شوند.
// آنلاک‌ها برآورد نمونه‌اند تا فید RootData/CryptoRank وصل شود.

export type UnlockKind = "NONE" | "LINEAR" | "CLIFF";

export interface CoinMeta {
  rank: number;
  symbol: string;
  name: string;
  category: string;
  price: number;
  change24h: number;
  atr: number;
  backers: string[];
  unlockKind: UnlockKind;
  unlock30dPct: number;
  nextUnlock: string;
  fundamental: number;
}

export const COINS: CoinMeta[] = [
 {
  "rank": 1,
  "symbol": "BTC",
  "name": "بیت‌کوین",
  "category": "L1",
  "price": 92000,
  "change24h": -3.21,
  "atr": 4106.88,
  "backers": [
   "BlackRock IBIT",
   "Fidelity",
   "Strategy"
  ],
  "unlockKind": "NONE",
  "unlock30dPct": 0,
  "nextUnlock": "بدون عرضه قفل‌شده",
  "fundamental": 98.0
 },
 {
  "rank": 2,
  "symbol": "ETH",
  "name": "اتریوم",
  "category": "L1",
  "price": 3100,
  "change24h": 0.47,
  "atr": 142.848,
  "backers": [
   "Ethereum Foundation",
   "Consensys"
  ],
  "unlockKind": "NONE",
  "unlock30dPct": 0,
  "nextUnlock": "بدون عرضه قفل‌شده",
  "fundamental": 80.4
 },
 {
  "rank": 3,
  "symbol": "XRP",
  "name": "ریپل",
  "category": "Payments",
  "price": 2.1,
  "change24h": -1.21,
  "atr": 0.080325,
  "backers": [
   "a16z",
   "Google Ventures"
  ],
  "unlockKind": "LINEAR",
  "unlock30dPct": 1.0,
  "nextUnlock": "آزادسازی خطی؛ حدود ۱٫۰٪ در ۳۰ روز",
  "fundamental": 67.5
 },
 {
  "rank": 4,
  "symbol": "BNB",
  "name": "بی‌ان‌بی",
  "category": "Exchange",
  "price": 880,
  "change24h": 3.57,
  "atr": 32.032,
  "backers": [
   "Binance"
  ],
  "unlockKind": "NONE",
  "unlock30dPct": 0,
  "nextUnlock": "بدون عرضه قفل‌شده",
  "fundamental": 73.8
 },
 {
  "rank": 5,
  "symbol": "SOL",
  "name": "سولانا",
  "category": "L1",
  "price": 140,
  "change24h": -0.33,
  "atr": 5.8464,
  "backers": [
   "Multicoin",
   "a16z",
   "Polychain"
  ],
  "unlockKind": "LINEAR",
  "unlock30dPct": 0.4,
  "nextUnlock": "آزادسازی خطی؛ حدود ۰٫۴٪ در ۳۰ روز",
  "fundamental": 80.0
 },
 {
  "rank": 6,
  "symbol": "DOGE",
  "name": "دوج‌کوین",
  "category": "Meme",
  "price": 0.15,
  "change24h": -0.42,
  "atr": 0.0136425,
  "backers": [],
  "unlockKind": "NONE",
  "unlock30dPct": 0,
  "nextUnlock": "بدون عرضه قفل‌شده",
  "fundamental": 56.9
 },
 {
  "rank": 7,
  "symbol": "TRX",
  "name": "ترون",
  "category": "L1",
  "price": 0.28,
  "change24h": 2.03,
  "atr": 0.0116928,
  "backers": [],
  "unlockKind": "NONE",
  "unlock30dPct": 0,
  "nextUnlock": "بدون عرضه قفل‌شده",
  "fundamental": 65.4
 },
 {
  "rank": 8,
  "symbol": "ADA",
  "name": "کاردانو",
  "category": "L1",
  "price": 0.42,
  "change24h": 5.71,
  "atr": 0.021168,
  "backers": [],
  "unlockKind": "LINEAR",
  "unlock30dPct": 0.1,
  "nextUnlock": "آزادسازی خطی؛ حدود ۰٫۱٪ در ۳۰ روز",
  "fundamental": 57.2
 },
 {
  "rank": 9,
  "symbol": "HYPE",
  "name": "هایپرلیکوئید",
  "category": "DeFi",
  "price": 33,
  "change24h": -3.78,
  "atr": 2.079,
  "backers": [],
  "unlockKind": "CLIFF",
  "unlock30dPct": 1.2,
  "nextUnlock": "آنلاک ۱٫۲٪ از عرضه در ۳۰ روز آینده",
  "fundamental": 46.2
 },
 {
  "rank": 10,
  "symbol": "LINK",
  "name": "چین‌لینک",
  "category": "Oracle",
  "price": 13,
  "change24h": 7.17,
  "atr": 0.7293,
  "backers": [
   "Framework"
  ],
  "unlockKind": "LINEAR",
  "unlock30dPct": 0.9,
  "nextUnlock": "آزادسازی خطی؛ حدود ۰٫۹٪ در ۳۰ روز",
  "fundamental": 56.9
 },
 {
  "rank": 11,
  "symbol": "XLM",
  "name": "استلار",
  "category": "Payments",
  "price": 0.24,
  "change24h": 5.56,
  "atr": 0.009396,
  "backers": [
   "Stripe"
  ],
  "unlockKind": "NONE",
  "unlock30dPct": 0,
  "nextUnlock": "بدون عرضه قفل‌شده",
  "fundamental": 64.1
 },
 {
  "rank": 12,
  "symbol": "BCH",
  "name": "بیت‌کوین کش",
  "category": "Payments",
  "price": 520,
  "change24h": -2.49,
  "atr": 19.89,
  "backers": [],
  "unlockKind": "NONE",
  "unlock30dPct": 0,
  "nextUnlock": "بدون عرضه قفل‌شده",
  "fundamental": 60.3
 },
 {
  "rank": 13,
  "symbol": "SUI",
  "name": "سویی",
  "category": "L1",
  "price": 1.6,
  "change24h": -6.05,
  "atr": 0.08064,
  "backers": [
   "a16z",
   "Jump Crypto",
   "Binance Labs"
  ],
  "unlockKind": "CLIFF",
  "unlock30dPct": 1.5,
  "nextUnlock": "آنلاک ۱٫۵٪ از عرضه در ۳۰ روز آینده",
  "fundamental": 61.0
 },
 {
  "rank": 14,
  "symbol": "AVAX",
  "name": "آوالانچ",
  "category": "L1",
  "price": 14,
  "change24h": -3.55,
  "atr": 0.65184,
  "backers": [
   "Polychain",
   "Galaxy"
  ],
  "unlockKind": "CLIFF",
  "unlock30dPct": 0.4,
  "nextUnlock": "آنلاک ۰٫۴٪ از عرضه در ۳۰ روز آینده",
  "fundamental": 58.2
 },
 {
  "rank": 15,
  "symbol": "LTC",
  "name": "لایت‌کوین",
  "category": "Payments",
  "price": 85,
  "change24h": -4.85,
  "atr": 3.40425,
  "backers": [],
  "unlockKind": "NONE",
  "unlock30dPct": 0,
  "nextUnlock": "بدون عرضه قفل‌شده",
  "fundamental": 58.1
 },
 {
  "rank": 16,
  "symbol": "HBAR",
  "name": "هدرا",
  "category": "L1",
  "price": 0.14,
  "change24h": -0.42,
  "atr": 0.007056,
  "backers": [
   "Google (Council)",
   "IBM (Council)"
  ],
  "unlockKind": "LINEAR",
  "unlock30dPct": 0.3,
  "nextUnlock": "آزادسازی خطی؛ حدود ۰٫۳٪ در ۳۰ روز",
  "fundamental": 51.8
 },
 {
  "rank": 17,
  "symbol": "TON",
  "name": "تون‌کوین",
  "category": "L1",
  "price": 1.6,
  "change24h": -5.07,
  "atr": 0.075264,
  "backers": [],
  "unlockKind": "CLIFF",
  "unlock30dPct": 0.6,
  "nextUnlock": "آنلاک ۰٫۶٪ از عرضه در ۳۰ روز آینده",
  "fundamental": 45.5
 },
 {
  "rank": 18,
  "symbol": "SHIB",
  "name": "شیبا اینو",
  "category": "Meme",
  "price": 8.5e-06,
  "change24h": -1.99,
  "atr": 6.57475e-07,
  "backers": [],
  "unlockKind": "NONE",
  "unlock30dPct": 0,
  "nextUnlock": "بدون عرضه قفل‌شده",
  "fundamental": 46.4
 },
 {
  "rank": 19,
  "symbol": "DOT",
  "name": "پولکادات",
  "category": "L0",
  "price": 2.3,
  "change24h": 3.79,
  "atr": 0.1311,
  "backers": [
   "Polychain",
   "Pantera"
  ],
  "unlockKind": "LINEAR",
  "unlock30dPct": 0.7,
  "nextUnlock": "آزادسازی خطی؛ حدود ۰٫۷٪ در ۳۰ روز",
  "fundamental": 58.6
 },
 {
  "rank": 20,
  "symbol": "UNI",
  "name": "یونی‌سواپ",
  "category": "DeFi",
  "price": 6.2,
  "change24h": 3.25,
  "atr": 0.42036,
  "backers": [
   "a16z",
   "Paradigm"
  ],
  "unlockKind": "LINEAR",
  "unlock30dPct": 0.2,
  "nextUnlock": "آزادسازی خطی؛ حدود ۰٫۲٪ در ۳۰ روز",
  "fundamental": 62.6
 },
 {
  "rank": 21,
  "symbol": "XMR",
  "name": "مونرو",
  "category": "Privacy",
  "price": 380,
  "change24h": -2.26,
  "atr": 19.855,
  "backers": [],
  "unlockKind": "LINEAR",
  "unlock30dPct": 0.05,
  "nextUnlock": "آزادسازی خطی؛ حدود ۰٫۱٪ در ۳۰ روز",
  "fundamental": 48.5
 },
 {
  "rank": 22,
  "symbol": "AAVE",
  "name": "آوه",
  "category": "DeFi",
  "price": 180,
  "change24h": -1.6,
  "atr": 10.044,
  "backers": [
   "Framework",
   "Blockchain Capital"
  ],
  "unlockKind": "NONE",
  "unlock30dPct": 0,
  "nextUnlock": "بدون عرضه قفل‌شده",
  "fundamental": 63.5
 },
 {
  "rank": 23,
  "symbol": "PEPE",
  "name": "پپه",
  "category": "Meme",
  "price": 4.5e-06,
  "change24h": -8.78,
  "atr": 3.40425e-07,
  "backers": [],
  "unlockKind": "NONE",
  "unlock30dPct": 0,
  "nextUnlock": "بدون عرضه قفل‌شده",
  "fundamental": 44.0
 },
 {
  "rank": 24,
  "symbol": "NEAR",
  "name": "نیر",
  "category": "L1",
  "price": 1.8,
  "change24h": 4.01,
  "atr": 0.096768,
  "backers": [
   "a16z",
   "Pantera"
  ],
  "unlockKind": "LINEAR",
  "unlock30dPct": 0.4,
  "nextUnlock": "آزادسازی خطی؛ حدود ۰٫۴٪ در ۳۰ روز",
  "fundamental": 59.0
 },
 {
  "rank": 25,
  "symbol": "ZEC",
  "name": "زی‌کش",
  "category": "Privacy",
  "price": 450,
  "change24h": 4.04,
  "atr": 24.9975,
  "backers": [
   "Pantera",
   "DCG"
  ],
  "unlockKind": "LINEAR",
  "unlock30dPct": 0.3,
  "nextUnlock": "آزادسازی خطی؛ حدود ۰٫۳٪ در ۳۰ روز",
  "fundamental": 53.5
 },
 {
  "rank": 26,
  "symbol": "APT",
  "name": "آپتوس",
  "category": "L1",
  "price": 2.2,
  "change24h": -5.63,
  "atr": 0.11088,
  "backers": [
   "a16z",
   "Jump Crypto",
   "Multicoin"
  ],
  "unlockKind": "CLIFF",
  "unlock30dPct": 1.0,
  "nextUnlock": "آنلاک ۱٫۰٪ از عرضه در ۳۰ روز آینده",
  "fundamental": 58.9
 },
 {
  "rank": 27,
  "symbol": "ICP",
  "name": "اینترنت کامپیوتر",
  "category": "L1",
  "price": 3.8,
  "change24h": 7.98,
  "atr": 0.193344,
  "backers": [
   "a16z",
   "Polychain"
  ],
  "unlockKind": "LINEAR",
  "unlock30dPct": 0.3,
  "nextUnlock": "آزادسازی خطی؛ حدود ۰٫۳٪ در ۳۰ روز",
  "fundamental": 58.8
 },
 {
  "rank": 28,
  "symbol": "ETC",
  "name": "اتریوم کلاسیک",
  "category": "L1",
  "price": 13.5,
  "change24h": -1.01,
  "atr": 0.73872,
  "backers": [
   "DCG"
  ],
  "unlockKind": "NONE",
  "unlock30dPct": 0,
  "nextUnlock": "بدون عرضه قفل‌شده",
  "fundamental": 55.2
 },
 {
  "rank": 29,
  "symbol": "ENA",
  "name": "اتنا",
  "category": "DeFi",
  "price": 0.25,
  "change24h": 5.59,
  "atr": 0.01605,
  "backers": [
   "Dragonfly",
   "Maelstrom"
  ],
  "unlockKind": "CLIFF",
  "unlock30dPct": 2.4,
  "nextUnlock": "آنلاک ۲٫۴٪ از عرضه در ۳۰ روز آینده",
  "fundamental": 33.2
 },
 {
  "rank": 30,
  "symbol": "ONDO",
  "name": "اوندو",
  "category": "RWA",
  "price": 0.48,
  "change24h": -4.07,
  "atr": 0.031104,
  "backers": [
   "Founders Fund",
   "Pantera"
  ],
  "unlockKind": "CLIFF",
  "unlock30dPct": 0.0,
  "nextUnlock": "آنلاک بعدی بیش از ۳۰ روز دیگر",
  "fundamental": 60.5
 },
 {
  "rank": 31,
  "symbol": "TAO",
  "name": "بیتنسور",
  "category": "AI",
  "price": 280,
  "change24h": -7.86,
  "atr": 22.344,
  "backers": [
   "Polychain",
   "DCG"
  ],
  "unlockKind": "LINEAR",
  "unlock30dPct": 0.5,
  "nextUnlock": "آزادسازی خطی؛ حدود ۰٫۵٪ در ۳۰ روز",
  "fundamental": 49.7
 },
 {
  "rank": 32,
  "symbol": "POL",
  "name": "پالیگان",
  "category": "L2",
  "price": 0.14,
  "change24h": 7.86,
  "atr": 0.0087696,
  "backers": [
   "Sequoia India",
   "SoftBank"
  ],
  "unlockKind": "LINEAR",
  "unlock30dPct": 0.2,
  "nextUnlock": "آزادسازی خطی؛ حدود ۰٫۲٪ در ۳۰ روز",
  "fundamental": 46.1
 },
 {
  "rank": 33,
  "symbol": "WLD",
  "name": "ورلدکوین",
  "category": "AI",
  "price": 0.6,
  "change24h": 7.64,
  "atr": 0.03612,
  "backers": [
   "a16z",
   "Blockchain Capital"
  ],
  "unlockKind": "CLIFF",
  "unlock30dPct": 2.1,
  "nextUnlock": "آنلاک ۲٫۱٪ از عرضه در ۳۰ روز آینده",
  "fundamental": 34.7
 },
 {
  "rank": 34,
  "symbol": "ARB",
  "name": "آربیتروم",
  "category": "L2",
  "price": 0.21,
  "change24h": 6.49,
  "atr": 0.0138852,
  "backers": [
   "Lightspeed",
   "Pantera"
  ],
  "unlockKind": "CLIFF",
  "unlock30dPct": 0.9,
  "nextUnlock": "آنلاک ۰٫۹٪ از عرضه در ۳۰ روز آینده",
  "fundamental": 45.2
 },
 {
  "rank": 35,
  "symbol": "RENDER",
  "name": "رندر",
  "category": "AI",
  "price": 1.6,
  "change24h": 4.5,
  "atr": 0.12208,
  "backers": [
   "Multicoin"
  ],
  "unlockKind": "LINEAR",
  "unlock30dPct": 0.2,
  "nextUnlock": "آزادسازی خطی؛ حدود ۰٫۲٪ در ۳۰ روز",
  "fundamental": 51.2
 },
 {
  "rank": 36,
  "symbol": "FET",
  "name": "فچ (ASI)",
  "category": "AI",
  "price": 0.25,
  "change24h": 2.11,
  "atr": 0.01855,
  "backers": [
   "DWF Labs"
  ],
  "unlockKind": "LINEAR",
  "unlock30dPct": 0.3,
  "nextUnlock": "آزادسازی خطی؛ حدود ۰٫۳٪ در ۳۰ روز",
  "fundamental": 44.1
 },
 {
  "rank": 37,
  "symbol": "ALGO",
  "name": "الگوراند",
  "category": "L1",
  "price": 0.14,
  "change24h": -3.72,
  "atr": 0.0071232,
  "backers": [
   "Union Square Ventures"
  ],
  "unlockKind": "LINEAR",
  "unlock30dPct": 0.2,
  "nextUnlock": "آزادسازی خطی؛ حدود ۰٫۲٪ در ۳۰ روز",
  "fundamental": 44.7
 },
 {
  "rank": 38,
  "symbol": "FIL",
  "name": "فایل‌کوین",
  "category": "Storage",
  "price": 1.6,
  "change24h": -1.08,
  "atr": 0.081664,
  "backers": [
   "Sequoia",
   "a16z"
  ],
  "unlockKind": "LINEAR",
  "unlock30dPct": 0.6,
  "nextUnlock": "آزادسازی خطی؛ حدود ۰٫۶٪ در ۳۰ روز",
  "fundamental": 52.8
 },
 {
  "rank": 39,
  "symbol": "ATOM",
  "name": "کازماس",
  "category": "L0",
  "price": 2.4,
  "change24h": 1.04,
  "atr": 0.12,
  "backers": [
   "Paradigm"
  ],
  "unlockKind": "LINEAR",
  "unlock30dPct": 0.6,
  "nextUnlock": "آزادسازی خطی؛ حدود ۰٫۶٪ در ۳۰ روز",
  "fundamental": 46.6
 },
 {
  "rank": 40,
  "symbol": "VET",
  "name": "وی‌چین",
  "category": "L1",
  "price": 0.013,
  "change24h": -3.04,
  "atr": 0.00057408,
  "backers": [],
  "unlockKind": "NONE",
  "unlock30dPct": 0,
  "nextUnlock": "بدون عرضه قفل‌شده",
  "fundamental": 48.8
 },
 {
  "rank": 41,
  "symbol": "KAS",
  "name": "کسپا",
  "category": "L1",
  "price": 0.05,
  "change24h": -1.01,
  "atr": 0.002592,
  "backers": [
   "Polychain"
  ],
  "unlockKind": "LINEAR",
  "unlock30dPct": 0.4,
  "nextUnlock": "آزادسازی خطی؛ حدود ۰٫۴٪ در ۳۰ روز",
  "fundamental": 47.9
 },
 {
  "rank": 42,
  "symbol": "OP",
  "name": "اپتیمیزم",
  "category": "L2",
  "price": 0.33,
  "change24h": 3.35,
  "atr": 0.021054,
  "backers": [
   "a16z",
   "Paradigm"
  ],
  "unlockKind": "CLIFF",
  "unlock30dPct": 0.7,
  "nextUnlock": "آنلاک ۰٫۷٪ از عرضه در ۳۰ روز آینده",
  "fundamental": 51.0
 },
 {
  "rank": 43,
  "symbol": "JUP",
  "name": "ژوپیتر",
  "category": "DeFi",
  "price": 0.25,
  "change24h": -0.3,
  "atr": 0.0138,
  "backers": [],
  "unlockKind": "CLIFF",
  "unlock30dPct": 1.0,
  "nextUnlock": "آنلاک ۱٫۰٪ از عرضه در ۳۰ روز آینده",
  "fundamental": 33.1
 },
 {
  "rank": 44,
  "symbol": "INJ",
  "name": "اینجکتیو",
  "category": "DeFi",
  "price": 5.6,
  "change24h": -6.83,
  "atr": 0.35952,
  "backers": [
   "Binance Labs",
   "Pantera"
  ],
  "unlockKind": "NONE",
  "unlock30dPct": 0,
  "nextUnlock": "بدون عرضه قفل‌شده",
  "fundamental": 62.8
 },
 {
  "rank": 45,
  "symbol": "SEI",
  "name": "سی",
  "category": "L1",
  "price": 0.15,
  "change24h": 0.22,
  "atr": 0.006768,
  "backers": [
   "Jump Crypto",
   "Multicoin"
  ],
  "unlockKind": "CLIFF",
  "unlock30dPct": 1.6,
  "nextUnlock": "آنلاک ۱٫۶٪ از عرضه در ۳۰ روز آینده",
  "fundamental": 42.2
 },
 {
  "rank": 46,
  "symbol": "TIA",
  "name": "سلستیا",
  "category": "Infra",
  "price": 0.65,
  "change24h": 0.21,
  "atr": 0.045539,
  "backers": [
   "Polychain",
   "Placeholder"
  ],
  "unlockKind": "CLIFF",
  "unlock30dPct": 1.9,
  "nextUnlock": "آنلاک ۱٫۹٪ از عرضه در ۳۰ روز آینده",
  "fundamental": 33.3
 },
 {
  "rank": 47,
  "symbol": "IMX",
  "name": "ایمیوتبل",
  "category": "Gaming",
  "price": 0.33,
  "change24h": 2.32,
  "atr": 0.02244,
  "backers": [
   "Coinbase Ventures",
   "Animoca Brands"
  ],
  "unlockKind": "CLIFF",
  "unlock30dPct": 0.6,
  "nextUnlock": "آنلاک ۰٫۶٪ از عرضه در ۳۰ روز آینده",
  "fundamental": 44.8
 },
 {
  "rank": 48,
  "symbol": "STX",
  "name": "استکس",
  "category": "L2",
  "price": 0.3,
  "change24h": -2.02,
  "atr": 0.018096,
  "backers": [
   "Union Square Ventures",
   "Winklevoss Capital"
  ],
  "unlockKind": "LINEAR",
  "unlock30dPct": 0.3,
  "nextUnlock": "آزادسازی خطی؛ حدود ۰٫۳٪ در ۳۰ روز",
  "fundamental": 41.3
 },
 {
  "rank": 49,
  "symbol": "GRT",
  "name": "گراف",
  "category": "Infra",
  "price": 0.045,
  "change24h": 3.4,
  "atr": 0.0028179,
  "backers": [
   "Multicoin",
   "Framework",
   "Coinbase Ventures"
  ],
  "unlockKind": "LINEAR",
  "unlock30dPct": 0.2,
  "nextUnlock": "آزادسازی خطی؛ حدود ۰٫۲٪ در ۳۰ روز",
  "fundamental": 60.0
 },
 {
  "rank": 50,
  "symbol": "BONK",
  "name": "بونک",
  "category": "Meme",
  "price": 9.5e-06,
  "change24h": 12.13,
  "atr": 9.12475e-07,
  "backers": [],
  "unlockKind": "LINEAR",
  "unlock30dPct": 0.3,
  "nextUnlock": "آزادسازی خطی؛ حدود ۰٫۳٪ در ۳۰ روز",
  "fundamental": 27.9
 },
 {
  "rank": 51,
  "symbol": "PYTH",
  "name": "پایت",
  "category": "Oracle",
  "price": 0.07,
  "change24h": -1.16,
  "atr": 0.004389,
  "backers": [
   "Jump Crypto"
  ],
  "unlockKind": "CLIFF",
  "unlock30dPct": 0.0,
  "nextUnlock": "آنلاک بعدی بیش از ۳۰ روز دیگر",
  "fundamental": 49.4
 },
 {
  "rank": 52,
  "symbol": "CRV",
  "name": "کرو",
  "category": "DeFi",
  "price": 0.38,
  "change24h": 2.86,
  "atr": 0.023484,
  "backers": [],
  "unlockKind": "LINEAR",
  "unlock30dPct": 0.4,
  "nextUnlock": "آزادسازی خطی؛ حدود ۰٫۴٪ در ۳۰ روز",
  "fundamental": 36.6
 },
 {
  "rank": 53,
  "symbol": "LDO",
  "name": "لیدو",
  "category": "LSD",
  "price": 0.6,
  "change24h": -1.82,
  "atr": 0.03492,
  "backers": [
   "Paradigm",
   "Dragonfly"
  ],
  "unlockKind": "NONE",
  "unlock30dPct": 0,
  "nextUnlock": "بدون عرضه قفل‌شده",
  "fundamental": 61.1
 },
 {
  "rank": 54,
  "symbol": "QNT",
  "name": "کوانت",
  "category": "Infra",
  "price": 75,
  "change24h": -1.49,
  "atr": 4.557,
  "backers": [],
  "unlockKind": "NONE",
  "unlock30dPct": 0,
  "nextUnlock": "بدون عرضه قفل‌شده",
  "fundamental": 45.9
 },
 {
  "rank": 55,
  "symbol": "WIF",
  "name": "دوگ‌ویف‌هت",
  "category": "Meme",
  "price": 0.38,
  "change24h": 5.31,
  "atr": 0.035207,
  "backers": [],
  "unlockKind": "NONE",
  "unlock30dPct": 0,
  "nextUnlock": "بدون عرضه قفل‌شده",
  "fundamental": 35.7
 },
 {
  "rank": 56,
  "symbol": "FLOKI",
  "name": "فلوکی",
  "category": "Meme",
  "price": 5e-05,
  "change24h": 5.08,
  "atr": 4.3775e-06,
  "backers": [],
  "unlockKind": "LINEAR",
  "unlock30dPct": 0.1,
  "nextUnlock": "آزادسازی خطی؛ حدود ۰٫۱٪ در ۳۰ روز",
  "fundamental": 28.6
 },
 {
  "rank": 57,
  "symbol": "TRUMP",
  "name": "آفیشال ترامپ",
  "category": "Meme",
  "price": 5.8,
  "change24h": -3.35,
  "atr": 0.49793,
  "backers": [],
  "unlockKind": "CLIFF",
  "unlock30dPct": 2.5,
  "nextUnlock": "آنلاک ۲٫۵٪ از عرضه در ۳۰ روز آینده",
  "fundamental": 6.9
 },
 {
  "rank": 58,
  "symbol": "PENGU",
  "name": "پاجی پنگوئن",
  "category": "Meme",
  "price": 0.011,
  "change24h": 4.82,
  "atr": 0.00092565,
  "backers": [],
  "unlockKind": "CLIFF",
  "unlock30dPct": 0.8,
  "nextUnlock": "آنلاک ۰٫۸٪ از عرضه در ۳۰ روز آینده",
  "fundamental": 22.0
 },
 {
  "rank": 59,
  "symbol": "SAND",
  "name": "سندباکس",
  "category": "Gaming",
  "price": 0.15,
  "change24h": -0.83,
  "atr": 0.010812,
  "backers": [
   "Animoca Brands",
   "SoftBank"
  ],
  "unlockKind": "LINEAR",
  "unlock30dPct": 0.4,
  "nextUnlock": "آزادسازی خطی؛ حدود ۰٫۴٪ در ۳۰ روز",
  "fundamental": 38.4
 },
 {
  "rank": 60,
  "symbol": "MANA",
  "name": "دیسنترالند",
  "category": "Gaming",
  "price": 0.15,
  "change24h": 0.51,
  "atr": 0.009486,
  "backers": [
   "DCG"
  ],
  "unlockKind": "NONE",
  "unlock30dPct": 0,
  "nextUnlock": "بدون عرضه قفل‌شده",
  "fundamental": 47.9
 },
 {
  "rank": 61,
  "symbol": "AXS",
  "name": "اکسی اینفینیتی",
  "category": "Gaming",
  "price": 1.0,
  "change24h": -2.46,
  "atr": 0.06392,
  "backers": [
   "a16z",
   "Paradigm"
  ],
  "unlockKind": "LINEAR",
  "unlock30dPct": 0.5,
  "nextUnlock": "آزادسازی خطی؛ حدود ۰٫۵٪ در ۳۰ روز",
  "fundamental": 49.2
 },
 {
  "rank": 62,
  "symbol": "GALA",
  "name": "گالا",
  "category": "Gaming",
  "price": 0.008,
  "change24h": 7.21,
  "atr": 0.00056032,
  "backers": [],
  "unlockKind": "LINEAR",
  "unlock30dPct": 0.6,
  "nextUnlock": "آزادسازی خطی؛ حدود ۰٫۶٪ در ۳۰ روز",
  "fundamental": 33.2
 },
 {
  "rank": 63,
  "symbol": "APE",
  "name": "ایپ‌کوین",
  "category": "Gaming",
  "price": 0.3,
  "change24h": 7.67,
  "atr": 0.018972,
  "backers": [
   "a16z",
   "Animoca Brands"
  ],
  "unlockKind": "LINEAR",
  "unlock30dPct": 0.9,
  "nextUnlock": "آزادسازی خطی؛ حدود ۰٫۹٪ در ۳۰ روز",
  "fundamental": 39.3
 },
 {
  "rank": 64,
  "symbol": "CHZ",
  "name": "چیلیز",
  "category": "Fan",
  "price": 0.035,
  "change24h": 5.76,
  "atr": 0.00167475,
  "backers": [],
  "unlockKind": "NONE",
  "unlock30dPct": 0,
  "nextUnlock": "بدون عرضه قفل‌شده",
  "fundamental": 44.3
 },
 {
  "rank": 65,
  "symbol": "FLOW",
  "name": "فلو",
  "category": "L1",
  "price": 0.2,
  "change24h": 5.96,
  "atr": 0.01008,
  "backers": [
   "a16z",
   "Union Square Ventures"
  ],
  "unlockKind": "LINEAR",
  "unlock30dPct": 0.4,
  "nextUnlock": "آزادسازی خطی؛ حدود ۰٫۴٪ در ۳۰ روز",
  "fundamental": 43.5
 },
 {
  "rank": 66,
  "symbol": "EGLD",
  "name": "مالتی‌ورس‌ایکس",
  "category": "L1",
  "price": 7,
  "change24h": -1.22,
  "atr": 0.2856,
  "backers": [
   "Binance Labs"
  ],
  "unlockKind": "LINEAR",
  "unlock30dPct": 0.4,
  "nextUnlock": "آزادسازی خطی؛ حدود ۰٫۴٪ در ۳۰ روز",
  "fundamental": 43.4
 },
 {
  "rank": 67,
  "symbol": "THETA",
  "name": "تتا",
  "category": "Infra",
  "price": 0.35,
  "change24h": -1.71,
  "atr": 0.0217,
  "backers": [
   "Samsung Next"
  ],
  "unlockKind": "NONE",
  "unlock30dPct": 0,
  "nextUnlock": "بدون عرضه قفل‌شده",
  "fundamental": 46.8
 },
 {
  "rank": 68,
  "symbol": "XTZ",
  "name": "تزوس",
  "category": "L1",
  "price": 0.5,
  "change24h": 3.75,
  "atr": 0.02376,
  "backers": [
   "Polychain"
  ],
  "unlockKind": "LINEAR",
  "unlock30dPct": 0.3,
  "nextUnlock": "آزادسازی خطی؛ حدود ۰٫۳٪ در ۳۰ روز",
  "fundamental": 44.0
 },
 {
  "rank": 69,
  "symbol": "NEO",
  "name": "نئو",
  "category": "L1",
  "price": 4,
  "change24h": -4.17,
  "atr": 0.19968,
  "backers": [],
  "unlockKind": "NONE",
  "unlock30dPct": 0,
  "nextUnlock": "بدون عرضه قفل‌شده",
  "fundamental": 43.5
 },
 {
  "rank": 70,
  "symbol": "IOTA",
  "name": "آیوتا",
  "category": "L1",
  "price": 0.1,
  "change24h": 5.1,
  "atr": 0.00408,
  "backers": [],
  "unlockKind": "LINEAR",
  "unlock30dPct": 0.3,
  "nextUnlock": "آزادسازی خطی؛ حدود ۰٫۳٪ در ۳۰ روز",
  "fundamental": 34.7
 },
 {
  "rank": 71,
  "symbol": "KAIA",
  "name": "کایا",
  "category": "L1",
  "price": 0.08,
  "change24h": 3.48,
  "atr": 0.00384,
  "backers": [
   "Kakao",
   "LINE"
  ],
  "unlockKind": "LINEAR",
  "unlock30dPct": 0.2,
  "nextUnlock": "آزادسازی خطی؛ حدود ۰٫۲٪ در ۳۰ روز",
  "fundamental": 38.5
 },
 {
  "rank": 72,
  "symbol": "RUNE",
  "name": "ثورچین",
  "category": "DeFi",
  "price": 0.6,
  "change24h": 8.11,
  "atr": 0.03924,
  "backers": [
   "Multicoin"
  ],
  "unlockKind": "NONE",
  "unlock30dPct": 0,
  "nextUnlock": "بدون عرضه قفل‌شده",
  "fundamental": 52.1
 },
 {
  "rank": 73,
  "symbol": "SNX",
  "name": "سینتتیکس",
  "category": "DeFi",
  "price": 0.5,
  "change24h": 3.53,
  "atr": 0.0327,
  "backers": [
   "Framework",
   "Paradigm"
  ],
  "unlockKind": "NONE",
  "unlock30dPct": 0,
  "nextUnlock": "بدون عرضه قفل‌شده",
  "fundamental": 58.0
 },
 {
  "rank": 74,
  "symbol": "COMP",
  "name": "کامپاند",
  "category": "DeFi",
  "price": 25,
  "change24h": 4.84,
  "atr": 1.635,
  "backers": [
   "a16z",
   "Polychain"
  ],
  "unlockKind": "NONE",
  "unlock30dPct": 0,
  "nextUnlock": "بدون عرضه قفل‌شده",
  "fundamental": 57.9
 },
 {
  "rank": 75,
  "symbol": "CAKE",
  "name": "پنکیک‌سواپ",
  "category": "DeFi",
  "price": 2.2,
  "change24h": -1.27,
  "atr": 0.14784,
  "backers": [],
  "unlockKind": "LINEAR",
  "unlock30dPct": 0.4,
  "nextUnlock": "آزادسازی خطی؛ حدود ۰٫۴٪ در ۳۰ روز",
  "fundamental": 33.1
 },
 {
  "rank": 76,
  "symbol": "1INCH",
  "name": "وان‌اینچ",
  "category": "DeFi",
  "price": 0.17,
  "change24h": 3.23,
  "atr": 0.00867,
  "backers": [
   "Pantera",
   "Binance Labs"
  ],
  "unlockKind": "NONE",
  "unlock30dPct": 0,
  "nextUnlock": "بدون عرضه قفل‌شده",
  "fundamental": 57.6
 },
 {
  "rank": 77,
  "symbol": "SUSHI",
  "name": "سوشی",
  "category": "DeFi",
  "price": 0.4,
  "change24h": -0.14,
  "atr": 0.02136,
  "backers": [],
  "unlockKind": "LINEAR",
  "unlock30dPct": 0.2,
  "nextUnlock": "آزادسازی خطی؛ حدود ۰٫۲٪ در ۳۰ روز",
  "fundamental": 34.7
 },
 {
  "rank": 78,
  "symbol": "YFI",
  "name": "یرن فایننس",
  "category": "DeFi",
  "price": 3800,
  "change24h": -6.81,
  "atr": 212.04,
  "backers": [],
  "unlockKind": "NONE",
  "unlock30dPct": 0,
  "nextUnlock": "بدون عرضه قفل‌شده",
  "fundamental": 42.4
 },
 {
  "rank": 79,
  "symbol": "ZRO",
  "name": "لیرزیرو",
  "category": "Infra",
  "price": 1.3,
  "change24h": 0.66,
  "atr": 0.090272,
  "backers": [
   "a16z",
   "Sequoia"
  ],
  "unlockKind": "CLIFF",
  "unlock30dPct": 2.3,
  "nextUnlock": "آنلاک ۲٫۳٪ از عرضه در ۳۰ روز آینده",
  "fundamental": 30.6
 },
 {
  "rank": 80,
  "symbol": "STRK",
  "name": "استارک‌نت",
  "category": "L2",
  "price": 0.12,
  "change24h": -4.24,
  "atr": 0.0064728,
  "backers": [
   "Paradigm",
   "Sequoia"
  ],
  "unlockKind": "CLIFF",
  "unlock30dPct": 1.3,
  "nextUnlock": "آنلاک ۱٫۳٪ از عرضه در ۳۰ روز آینده",
  "fundamental": 39.4
 },
 {
  "rank": 81,
  "symbol": "ZK",
  "name": "زی‌کی‌سینک",
  "category": "L2",
  "price": 0.04,
  "change24h": 2.5,
  "atr": 0.002552,
  "backers": [
   "Dragonfly",
   "Blockchain Capital"
  ],
  "unlockKind": "CLIFF",
  "unlock30dPct": 1.7,
  "nextUnlock": "آنلاک ۱٫۷٪ از عرضه در ۳۰ روز آینده",
  "fundamental": 29.7
 },
 {
  "rank": 82,
  "symbol": "MNT",
  "name": "منتل",
  "category": "L2",
  "price": 1.2,
  "change24h": -3.76,
  "atr": 0.064032,
  "backers": [
   "Bybit"
  ],
  "unlockKind": "NONE",
  "unlock30dPct": 0,
  "nextUnlock": "بدون عرضه قفل‌شده",
  "fundamental": 44.9
 },
 {
  "rank": 83,
  "symbol": "BLUR",
  "name": "بلور",
  "category": "NFT",
  "price": 0.04,
  "change24h": -8.15,
  "atr": 0.002968,
  "backers": [
   "Paradigm"
  ],
  "unlockKind": "CLIFF",
  "unlock30dPct": 0.9,
  "nextUnlock": "آنلاک ۰٫۹٪ از عرضه در ۳۰ روز آینده",
  "fundamental": 36.7
 },
 {
  "rank": 84,
  "symbol": "DYDX",
  "name": "دی‌وای‌دی‌ایکس",
  "category": "DeFi",
  "price": 0.25,
  "change24h": -0.17,
  "atr": 0.01275,
  "backers": [
   "a16z",
   "Paradigm"
  ],
  "unlockKind": "CLIFF",
  "unlock30dPct": 0.8,
  "nextUnlock": "آنلاک ۰٫۸٪ از عرضه در ۳۰ روز آینده",
  "fundamental": 43.5
 },
 {
  "rank": 85,
  "symbol": "GMX",
  "name": "جی‌ام‌ایکس",
  "category": "DeFi",
  "price": 9,
  "change24h": -4.91,
  "atr": 0.486,
  "backers": [],
  "unlockKind": "NONE",
  "unlock30dPct": 0,
  "nextUnlock": "بدون عرضه قفل‌شده",
  "fundamental": 41.6
 },
 {
  "rank": 86,
  "symbol": "JTO",
  "name": "جیتو",
  "category": "LSD",
  "price": 0.45,
  "change24h": 2.15,
  "atr": 0.027,
  "backers": [
   "Multicoin",
   "Framework"
  ],
  "unlockKind": "CLIFF",
  "unlock30dPct": 1.1,
  "nextUnlock": "آنلاک ۱٫۱٪ از عرضه در ۳۰ روز آینده",
  "fundamental": 40.5
 },
 {
  "rank": 87,
  "symbol": "RAY",
  "name": "ریدیوم",
  "category": "DeFi",
  "price": 1.1,
  "change24h": 2.98,
  "atr": 0.0561,
  "backers": [],
  "unlockKind": "NONE",
  "unlock30dPct": 0,
  "nextUnlock": "بدون عرضه قفل‌شده",
  "fundamental": 41.3
 },
 {
  "rank": 88,
  "symbol": "PENDLE",
  "name": "پندل",
  "category": "DeFi",
  "price": 2.6,
  "change24h": 7.75,
  "atr": 0.16536,
  "backers": [
   "Binance Labs",
   "Mechanism"
  ],
  "unlockKind": "LINEAR",
  "unlock30dPct": 0.5,
  "nextUnlock": "آزادسازی خطی؛ حدود ۰٫۵٪ در ۳۰ روز",
  "fundamental": 39.7
 },
 {
  "rank": 89,
  "symbol": "ETHFI",
  "name": "اتر.فای",
  "category": "LSD",
  "price": 0.75,
  "change24h": -3.42,
  "atr": 0.04635,
  "backers": [
   "North Island Ventures"
  ],
  "unlockKind": "CLIFF",
  "unlock30dPct": 1.4,
  "nextUnlock": "آنلاک ۱٫۴٪ از عرضه در ۳۰ روز آینده",
  "fundamental": 25.5
 },
 {
  "rank": 90,
  "symbol": "EIGEN",
  "name": "آیگن‌لیر",
  "category": "Infra",
  "price": 0.5,
  "change24h": -4.12,
  "atr": 0.02852,
  "backers": [
   "a16z",
   "Polychain"
  ],
  "unlockKind": "CLIFF",
  "unlock30dPct": 2.0,
  "nextUnlock": "آنلاک ۲٫۰٪ از عرضه در ۳۰ روز آینده",
  "fundamental": 32.0
 },
 {
  "rank": 91,
  "symbol": "W",
  "name": "ورم‌هول",
  "category": "Infra",
  "price": 0.05,
  "change24h": 7.8,
  "atr": 0.003503,
  "backers": [
   "Jump Crypto"
  ],
  "unlockKind": "CLIFF",
  "unlock30dPct": 1.3,
  "nextUnlock": "آنلاک ۱٫۳٪ از عرضه در ۳۰ روز آینده",
  "fundamental": 32.2
 },
 {
  "rank": 92,
  "symbol": "AEVO",
  "name": "ایوو",
  "category": "DeFi",
  "price": 0.05,
  "change24h": 9.17,
  "atr": 0.00333,
  "backers": [
   "Paradigm"
  ],
  "unlockKind": "CLIFF",
  "unlock30dPct": 1.5,
  "nextUnlock": "آنلاک ۱٫۵٪ از عرضه در ۳۰ روز آینده",
  "fundamental": 30.3
 },
 {
  "rank": 93,
  "symbol": "PIXEL",
  "name": "پیکسلز",
  "category": "Gaming",
  "price": 0.012,
  "change24h": 4.03,
  "atr": 0.00087312,
  "backers": [
   "Animoca Brands"
  ],
  "unlockKind": "CLIFF",
  "unlock30dPct": 2.0,
  "nextUnlock": "آنلاک ۲٫۰٪ از عرضه در ۳۰ روز آینده",
  "fundamental": 19.7
 },
 {
  "rank": 94,
  "symbol": "PORTAL",
  "name": "پورتال",
  "category": "Gaming",
  "price": 0.025,
  "change24h": 4.31,
  "atr": 0.001683,
  "backers": [
   "Binance Labs"
  ],
  "unlockKind": "CLIFF",
  "unlock30dPct": 2.2,
  "nextUnlock": "آنلاک ۲٫۲٪ از عرضه در ۳۰ روز آینده",
  "fundamental": 23.8
 },
 {
  "rank": 95,
  "symbol": "MANTA",
  "name": "مانتا",
  "category": "L2",
  "price": 0.1,
  "change24h": -3.4,
  "atr": 0.004988,
  "backers": [
   "Polychain",
   "Binance Labs"
  ],
  "unlockKind": "CLIFF",
  "unlock30dPct": 1.6,
  "nextUnlock": "آنلاک ۱٫۶٪ از عرضه در ۳۰ روز آینده",
  "fundamental": 35.1
 },
 {
  "rank": 96,
  "symbol": "DYM",
  "name": "دایمنشن",
  "category": "Infra",
  "price": 0.1,
  "change24h": -2.43,
  "atr": 0.006758,
  "backers": [
   "Big Brain Holdings"
  ],
  "unlockKind": "CLIFF",
  "unlock30dPct": 1.8,
  "nextUnlock": "آنلاک ۱٫۸٪ از عرضه در ۳۰ روز آینده",
  "fundamental": 21.2
 },
 {
  "rank": 97,
  "symbol": "ALT",
  "name": "آلت‌لیر",
  "category": "Infra",
  "price": 0.015,
  "change24h": 1.48,
  "atr": 0.0008184,
  "backers": [
   "Polychain",
   "Binance Labs"
  ],
  "unlockKind": "CLIFF",
  "unlock30dPct": 2.6,
  "nextUnlock": "آنلاک ۲٫۶٪ از عرضه در ۳۰ روز آینده",
  "fundamental": 25.9
 },
 {
  "rank": 98,
  "symbol": "AXL",
  "name": "اکسلار",
  "category": "Infra",
  "price": 0.15,
  "change24h": -3.96,
  "atr": 0.009579,
  "backers": [
   "Dragonfly",
   "Polychain"
  ],
  "unlockKind": "LINEAR",
  "unlock30dPct": 0.6,
  "nextUnlock": "آزادسازی خطی؛ حدود ۰٫۶٪ در ۳۰ روز",
  "fundamental": 43.8
 },
 {
  "rank": 99,
  "symbol": "METIS",
  "name": "متیس",
  "category": "L2",
  "price": 8,
  "change24h": -2.8,
  "atr": 0.50576,
  "backers": [],
  "unlockKind": "LINEAR",
  "unlock30dPct": 0.5,
  "nextUnlock": "آزادسازی خطی؛ حدود ۰٫۵٪ در ۳۰ روز",
  "fundamental": 29.6
 },
 {
  "rank": 100,
  "symbol": "OSMO",
  "name": "اوسموسیس",
  "category": "DeFi",
  "price": 0.1,
  "change24h": 2.48,
  "atr": 0.00588,
  "backers": [
   "Paradigm"
  ],
  "unlockKind": "LINEAR",
  "unlock30dPct": 0.4,
  "nextUnlock": "آزادسازی خطی؛ حدود ۰٫۴٪ در ۳۰ روز",
  "fundamental": 39.4
 },
 {
  "rank": 101,
  "symbol": "AKT",
  "name": "آکاش",
  "category": "AI",
  "price": 0.6,
  "change24h": 6.79,
  "atr": 0.04242,
  "backers": [],
  "unlockKind": "LINEAR",
  "unlock30dPct": 0.4,
  "nextUnlock": "آزادسازی خطی؛ حدود ۰٫۴٪ در ۳۰ روز",
  "fundamental": 30.3
 },
 {
  "rank": 102,
  "symbol": "AR",
  "name": "آرویو",
  "category": "Storage",
  "price": 4.5,
  "change24h": 8.49,
  "atr": 0.28188,
  "backers": [
   "a16z",
   "Union Square Ventures"
  ],
  "unlockKind": "NONE",
  "unlock30dPct": 0,
  "nextUnlock": "بدون عرضه قفل‌شده",
  "fundamental": 48.8
 },
 {
  "rank": 103,
  "symbol": "ARKM",
  "name": "آرکام",
  "category": "AI",
  "price": 0.25,
  "change24h": 1.47,
  "atr": 0.0154,
  "backers": [
   "Founders Fund"
  ],
  "unlockKind": "CLIFF",
  "unlock30dPct": 1.5,
  "nextUnlock": "آنلاک ۱٫۵٪ از عرضه در ۳۰ روز آینده",
  "fundamental": 29.2
 },
 {
  "rank": 104,
  "symbol": "VIRTUAL",
  "name": "ویرچوالز",
  "category": "AI",
  "price": 0.9,
  "change24h": -8.77,
  "atr": 0.06678,
  "backers": [],
  "unlockKind": "NONE",
  "unlock30dPct": 0,
  "nextUnlock": "بدون عرضه قفل‌شده",
  "fundamental": 39.6
 },
 {
  "rank": 105,
  "symbol": "AIXBT",
  "name": "ای‌آی‌ایکس‌بی‌تی",
  "category": "AI",
  "price": 0.06,
  "change24h": 1.27,
  "atr": 0.004284,
  "backers": [],
  "unlockKind": "NONE",
  "unlock30dPct": 0,
  "nextUnlock": "بدون عرضه قفل‌شده",
  "fundamental": 39.5
 },
 {
  "rank": 106,
  "symbol": "GRASS",
  "name": "گرس",
  "category": "AI",
  "price": 0.4,
  "change24h": -2.01,
  "atr": 0.03192,
  "backers": [
   "Polychain",
   "Hack VC"
  ],
  "unlockKind": "CLIFF",
  "unlock30dPct": 1.9,
  "nextUnlock": "آنلاک ۱٫۹٪ از عرضه در ۳۰ روز آینده",
  "fundamental": 25.3
 },
 {
  "rank": 107,
  "symbol": "IO",
  "name": "آی‌او.نت",
  "category": "AI",
  "price": 0.2,
  "change24h": -7.02,
  "atr": 0.01246,
  "backers": [
   "Multicoin",
   "Hack VC"
  ],
  "unlockKind": "CLIFF",
  "unlock30dPct": 1.6,
  "nextUnlock": "آنلاک ۱٫۶٪ از عرضه در ۳۰ روز آینده",
  "fundamental": 28.0
 },
 {
  "rank": 108,
  "symbol": "ATH",
  "name": "ایتر",
  "category": "AI",
  "price": 0.015,
  "change24h": -0.41,
  "atr": 0.00105,
  "backers": [],
  "unlockKind": "CLIFF",
  "unlock30dPct": 2.0,
  "nextUnlock": "آنلاک ۲٫۰٪ از عرضه در ۳۰ روز آینده",
  "fundamental": 15.3
 },
 {
  "rank": 109,
  "symbol": "NEIRO",
  "name": "نیرو",
  "category": "Meme",
  "price": 0.00015,
  "change24h": 10.69,
  "atr": 1.44075e-05,
  "backers": [],
  "unlockKind": "NONE",
  "unlock30dPct": 0,
  "nextUnlock": "بدون عرضه قفل‌شده",
  "fundamental": 29.2
 },
 {
  "rank": 110,
  "symbol": "POPCAT",
  "name": "پاپ‌کت",
  "category": "Meme",
  "price": 0.12,
  "change24h": 6.8,
  "atr": 0.008874,
  "backers": [],
  "unlockKind": "NONE",
  "unlock30dPct": 0,
  "nextUnlock": "بدون عرضه قفل‌شده",
  "fundamental": 29.1
 },
 {
  "rank": 111,
  "symbol": "MEW",
  "name": "کت این داگز ورلد",
  "category": "Meme",
  "price": 0.0015,
  "change24h": -3.15,
  "atr": 0.000116025,
  "backers": [],
  "unlockKind": "NONE",
  "unlock30dPct": 0,
  "nextUnlock": "بدون عرضه قفل‌شده",
  "fundamental": 29.0
 },
 {
  "rank": 112,
  "symbol": "BOME",
  "name": "بوک آو میم",
  "category": "Meme",
  "price": 0.0009,
  "change24h": -9.56,
  "atr": 7.2675e-05,
  "backers": [],
  "unlockKind": "NONE",
  "unlock30dPct": 0,
  "nextUnlock": "بدون عرضه قفل‌شده",
  "fundamental": 28.9
 },
 {
  "rank": 113,
  "symbol": "BRETT",
  "name": "برت",
  "category": "Meme",
  "price": 0.025,
  "change24h": -7.07,
  "atr": 0.0019975,
  "backers": [],
  "unlockKind": "NONE",
  "unlock30dPct": 0,
  "nextUnlock": "بدون عرضه قفل‌شده",
  "fundamental": 28.8
 },
 {
  "rank": 114,
  "symbol": "TURBO",
  "name": "توربو",
  "category": "Meme",
  "price": 0.0022,
  "change24h": -9.18,
  "atr": 0.00018139,
  "backers": [],
  "unlockKind": "NONE",
  "unlock30dPct": 0,
  "nextUnlock": "بدون عرضه قفل‌شده",
  "fundamental": 28.7
 },
 {
  "rank": 115,
  "symbol": "DOGS",
  "name": "داگز",
  "category": "Meme",
  "price": 5e-05,
  "change24h": -7.34,
  "atr": 3.91e-06,
  "backers": [],
  "unlockKind": "NONE",
  "unlock30dPct": 0,
  "nextUnlock": "بدون عرضه قفل‌شده",
  "fundamental": 28.7
 },
 {
  "rank": 116,
  "symbol": "NOT",
  "name": "نات‌کوین",
  "category": "Gaming",
  "price": 0.0009,
  "change24h": -2.33,
  "atr": 5.2632e-05,
  "backers": [],
  "unlockKind": "NONE",
  "unlock30dPct": 0,
  "nextUnlock": "بدون عرضه قفل‌شده",
  "fundamental": 38.6
 },
 {
  "rank": 117,
  "symbol": "CATI",
  "name": "کتیزن",
  "category": "Gaming",
  "price": 0.08,
  "change24h": -4.4,
  "atr": 0.005712,
  "backers": [],
  "unlockKind": "CLIFF",
  "unlock30dPct": 1.5,
  "nextUnlock": "آنلاک ۱٫۵٪ از عرضه در ۳۰ روز آینده",
  "fundamental": 19.0
 },
 {
  "rank": 118,
  "symbol": "HMSTR",
  "name": "همستر کامبت",
  "category": "Gaming",
  "price": 0.0003,
  "change24h": -7.21,
  "atr": 1.938e-05,
  "backers": [],
  "unlockKind": "CLIFF",
  "unlock30dPct": 1.0,
  "nextUnlock": "آنلاک ۱٫۰٪ از عرضه در ۳۰ روز آینده",
  "fundamental": 23.4
 },
 {
  "rank": 119,
  "symbol": "MEME",
  "name": "میم‌لند",
  "category": "Meme",
  "price": 0.0015,
  "change24h": 5.49,
  "atr": 0.000116025,
  "backers": [],
  "unlockKind": "CLIFF",
  "unlock30dPct": 1.2,
  "nextUnlock": "آنلاک ۱٫۲٪ از عرضه در ۳۰ روز آینده",
  "fundamental": 11.5
 },
 {
  "rank": 120,
  "symbol": "PEOPLE",
  "name": "کانستیتوشن داو",
  "category": "Meme",
  "price": 0.012,
  "change24h": 1.85,
  "atr": 0.0010914,
  "backers": [],
  "unlockKind": "NONE",
  "unlock30dPct": 0,
  "nextUnlock": "بدون عرضه قفل‌شده",
  "fundamental": 28.3
 },
 {
  "rank": 121,
  "symbol": "ORDI",
  "name": "اوردی",
  "category": "BTCFi",
  "price": 4.5,
  "change24h": -8.99,
  "atr": 0.35595,
  "backers": [],
  "unlockKind": "NONE",
  "unlock30dPct": 0,
  "nextUnlock": "بدون عرضه قفل‌شده",
  "fundamental": 38.2
 },
 {
  "rank": 122,
  "symbol": "SATS",
  "name": "ساتس (1000)",
  "category": "BTCFi",
  "price": 2e-08,
  "change24h": -2.29,
  "atr": 1.288e-09,
  "backers": [],
  "unlockKind": "NONE",
  "unlock30dPct": 0,
  "nextUnlock": "بدون عرضه قفل‌شده",
  "fundamental": 38.1
 },
 {
  "rank": 123,
  "symbol": "CORE",
  "name": "کور",
  "category": "BTCFi",
  "price": 0.3,
  "change24h": -0.25,
  "atr": 0.01932,
  "backers": [],
  "unlockKind": "LINEAR",
  "unlock30dPct": 0.5,
  "nextUnlock": "آزادسازی خطی؛ حدود ۰٫۵٪ در ۳۰ روز",
  "fundamental": 27.5
 },
 {
  "rank": 124,
  "symbol": "CFX",
  "name": "کانفلاکس",
  "category": "L1",
  "price": 0.08,
  "change24h": 7.46,
  "atr": 0.0041088,
  "backers": [],
  "unlockKind": "LINEAR",
  "unlock30dPct": 0.4,
  "nextUnlock": "آزادسازی خطی؛ حدود ۰٫۴٪ در ۳۰ روز",
  "fundamental": 28.3
 },
 {
  "rank": 125,
  "symbol": "ROSE",
  "name": "اوسیس",
  "category": "Privacy",
  "price": 0.017,
  "change24h": 4.64,
  "atr": 0.00090695,
  "backers": [
   "a16z",
   "Pantera"
  ],
  "unlockKind": "LINEAR",
  "unlock30dPct": 0.3,
  "nextUnlock": "آزادسازی خطی؛ حدود ۰٫۳٪ در ۳۰ روز",
  "fundamental": 44.2
 },
 {
  "rank": 126,
  "symbol": "KSM",
  "name": "کوزاما",
  "category": "L0",
  "price": 9,
  "change24h": 3.45,
  "atr": 0.432,
  "backers": [],
  "unlockKind": "LINEAR",
  "unlock30dPct": 0.3,
  "nextUnlock": "آزادسازی خطی؛ حدود ۰٫۳٪ در ۳۰ روز",
  "fundamental": 29.1
 },
 {
  "rank": 127,
  "symbol": "GLMR",
  "name": "مون‌بیم",
  "category": "L1",
  "price": 0.03,
  "change24h": -0.91,
  "atr": 0.0013392,
  "backers": [
   "Binance Labs"
  ],
  "unlockKind": "LINEAR",
  "unlock30dPct": 0.4,
  "nextUnlock": "آزادسازی خطی؛ حدود ۰٫۴٪ در ۳۰ روز",
  "fundamental": 37.1
 },
 {
  "rank": 128,
  "symbol": "ASTR",
  "name": "استار",
  "category": "L1",
  "price": 0.015,
  "change24h": -3.92,
  "atr": 0.0006624,
  "backers": [
   "Binance Labs"
  ],
  "unlockKind": "LINEAR",
  "unlock30dPct": 0.4,
  "nextUnlock": "آزادسازی خطی؛ حدود ۰٫۴٪ در ۳۰ روز",
  "fundamental": 37.0
 },
 {
  "rank": 129,
  "symbol": "MINA",
  "name": "مینا",
  "category": "L1",
  "price": 0.12,
  "change24h": -0.68,
  "atr": 0.004896,
  "backers": [
   "Polychain",
   "Coinbase Ventures"
  ],
  "unlockKind": "LINEAR",
  "unlock30dPct": 0.4,
  "nextUnlock": "آزادسازی خطی؛ حدود ۰٫۴٪ در ۳۰ روز",
  "fundamental": 43.0
 },
 {
  "rank": 130,
  "symbol": "CELO",
  "name": "سلو",
  "category": "L2",
  "price": 0.17,
  "change24h": 7.25,
  "atr": 0.0085782,
  "backers": [
   "a16z",
   "Polychain"
  ],
  "unlockKind": "LINEAR",
  "unlock30dPct": 0.3,
  "nextUnlock": "آزادسازی خطی؛ حدود ۰٫۳٪ در ۳۰ روز",
  "fundamental": 43.8
 },
 {
  "rank": 131,
  "symbol": "KAVA",
  "name": "کاوا",
  "category": "L1",
  "price": 0.12,
  "change24h": -0.05,
  "atr": 0.0056448,
  "backers": [],
  "unlockKind": "NONE",
  "unlock30dPct": 0,
  "nextUnlock": "بدون عرضه قفل‌شده",
  "fundamental": 37.4
 },
 {
  "rank": 132,
  "symbol": "IOTX",
  "name": "آیوتکس",
  "category": "DePIN",
  "price": 0.012,
  "change24h": 9.44,
  "atr": 0.0007812,
  "backers": [],
  "unlockKind": "NONE",
  "unlock30dPct": 0,
  "nextUnlock": "بدون عرضه قفل‌شده",
  "fundamental": 37.3
 },
 {
  "rank": 133,
  "symbol": "ANKR",
  "name": "انکر",
  "category": "Infra",
  "price": 0.009,
  "change24h": 9.66,
  "atr": 0.0005859,
  "backers": [],
  "unlockKind": "NONE",
  "unlock30dPct": 0,
  "nextUnlock": "بدون عرضه قفل‌شده",
  "fundamental": 37.3
 },
 {
  "rank": 134,
  "symbol": "SKL",
  "name": "اسکیل",
  "category": "L2",
  "price": 0.012,
  "change24h": 7.36,
  "atr": 0.00074472,
  "backers": [
   "Multicoin"
  ],
  "unlockKind": "LINEAR",
  "unlock30dPct": 0.6,
  "nextUnlock": "آزادسازی خطی؛ حدود ۰٫۶٪ در ۳۰ روز",
  "fundamental": 34.8
 },
 {
  "rank": 135,
  "symbol": "STORJ",
  "name": "استورج",
  "category": "Storage",
  "price": 0.15,
  "change24h": -0.91,
  "atr": 0.007917,
  "backers": [],
  "unlockKind": "LINEAR",
  "unlock30dPct": 0.4,
  "nextUnlock": "آزادسازی خطی؛ حدود ۰٫۴٪ در ۳۰ روز",
  "fundamental": 27.5
 },
 {
  "rank": 136,
  "symbol": "LPT",
  "name": "لایوپیر",
  "category": "AI",
  "price": 3.5,
  "change24h": 1.73,
  "atr": 0.2205,
  "backers": [
   "Coinbase Ventures"
  ],
  "unlockKind": "LINEAR",
  "unlock30dPct": 0.2,
  "nextUnlock": "آزادسازی خطی؛ حدود ۰٫۲٪ در ۳۰ روز",
  "fundamental": 38.3
 },
 {
  "rank": 137,
  "symbol": "API3",
  "name": "ای‌پی‌آی‌تری",
  "category": "Oracle",
  "price": 0.6,
  "change24h": -0.16,
  "atr": 0.03597,
  "backers": [],
  "unlockKind": "LINEAR",
  "unlock30dPct": 0.3,
  "nextUnlock": "آزادسازی خطی؛ حدود ۰٫۳٪ در ۳۰ روز",
  "fundamental": 28.3
 },
 {
  "rank": 138,
  "symbol": "BAND",
  "name": "بند پروتکل",
  "category": "Oracle",
  "price": 0.4,
  "change24h": 0.51,
  "atr": 0.02508,
  "backers": [
   "Sequoia"
  ],
  "unlockKind": "NONE",
  "unlock30dPct": 0,
  "nextUnlock": "بدون عرضه قفل‌شده",
  "fundamental": 45.9
 },
 {
  "rank": 139,
  "symbol": "UMA",
  "name": "یوما",
  "category": "Oracle",
  "price": 0.8,
  "change24h": -2.83,
  "atr": 0.03784,
  "backers": [],
  "unlockKind": "NONE",
  "unlock30dPct": 0,
  "nextUnlock": "بدون عرضه قفل‌شده",
  "fundamental": 36.9
 },
 {
  "rank": 140,
  "symbol": "LRC",
  "name": "لوپرینگ",
  "category": "L2",
  "price": 0.06,
  "change24h": 4.8,
  "atr": 0.0033756,
  "backers": [],
  "unlockKind": "NONE",
  "unlock30dPct": 0,
  "nextUnlock": "بدون عرضه قفل‌شده",
  "fundamental": 36.8
 },
 {
  "rank": 141,
  "symbol": "ENS",
  "name": "ای‌ان‌اس",
  "category": "Infra",
  "price": 10,
  "change24h": 4.79,
  "atr": 0.5766,
  "backers": [],
  "unlockKind": "LINEAR",
  "unlock30dPct": 0.5,
  "nextUnlock": "آزادسازی خطی؛ حدود ۰٫۵٪ در ۳۰ روز",
  "fundamental": 26.2
 },
 {
  "rank": 142,
  "symbol": "SSV",
  "name": "اس‌اس‌وی",
  "category": "LSD",
  "price": 4,
  "change24h": -6.97,
  "atr": 0.2256,
  "backers": [],
  "unlockKind": "LINEAR",
  "unlock30dPct": 0.5,
  "nextUnlock": "آزادسازی خطی؛ حدود ۰٫۵٪ در ۳۰ روز",
  "fundamental": 26.1
 },
 {
  "rank": 143,
  "symbol": "RPL",
  "name": "راکت پول",
  "category": "LSD",
  "price": 2.5,
  "change24h": 3.26,
  "atr": 0.147,
  "backers": [],
  "unlockKind": "LINEAR",
  "unlock30dPct": 0.4,
  "nextUnlock": "آزادسازی خطی؛ حدود ۰٫۴٪ در ۳۰ روز",
  "fundamental": 27.0
 },
 {
  "rank": 144,
  "symbol": "LQTY",
  "name": "لیکوئیتی",
  "category": "DeFi",
  "price": 0.5,
  "change24h": 3.42,
  "atr": 0.0273,
  "backers": [
   "Pantera"
  ],
  "unlockKind": "NONE",
  "unlock30dPct": 0,
  "nextUnlock": "بدون عرضه قفل‌شده",
  "fundamental": 45.5
 },
 {
  "rank": 145,
  "symbol": "CVX",
  "name": "کانوکس",
  "category": "DeFi",
  "price": 2,
  "change24h": 0.72,
  "atr": 0.1176,
  "backers": [],
  "unlockKind": "NONE",
  "unlock30dPct": 0,
  "nextUnlock": "بدون عرضه قفل‌شده",
  "fundamental": 36.4
 },
 {
  "rank": 146,
  "symbol": "BAL",
  "name": "بالانسر",
  "category": "DeFi",
  "price": 0.8,
  "change24h": -2.88,
  "atr": 0.04224,
  "backers": [],
  "unlockKind": "LINEAR",
  "unlock30dPct": 0.3,
  "nextUnlock": "آزادسازی خطی؛ حدود ۰٫۳٪ در ۳۰ روز",
  "fundamental": 27.7
 },
 {
  "rank": 147,
  "symbol": "ZRX",
  "name": "زیرو‌ایکس",
  "category": "DeFi",
  "price": 0.15,
  "change24h": 1.78,
  "atr": 0.00765,
  "backers": [
   "Pantera",
   "Polychain"
  ],
  "unlockKind": "NONE",
  "unlock30dPct": 0,
  "nextUnlock": "بدون عرضه قفل‌شده",
  "fundamental": 51.3
 },
 {
  "rank": 148,
  "symbol": "BAT",
  "name": "بت",
  "category": "Infra",
  "price": 0.18,
  "change24h": -4.17,
  "atr": 0.0095976,
  "backers": [],
  "unlockKind": "NONE",
  "unlock30dPct": 0,
  "nextUnlock": "بدون عرضه قفل‌شده",
  "fundamental": 36.3
 },
 {
  "rank": 149,
  "symbol": "MASK",
  "name": "ماسک نتورک",
  "category": "Social",
  "price": 0.6,
  "change24h": -6.64,
  "atr": 0.03549,
  "backers": [
   "Binance Labs"
  ],
  "unlockKind": "LINEAR",
  "unlock30dPct": 0.5,
  "nextUnlock": "آزادسازی خطی؛ حدود ۰٫۵٪ در ۳۰ روز",
  "fundamental": 34.7
 },
 {
  "rank": 150,
  "symbol": "TWT",
  "name": "تراست ولت",
  "category": "Wallet",
  "price": 0.9,
  "change24h": 7.15,
  "atr": 0.04815,
  "backers": [
   "Binance"
  ],
  "unlockKind": "NONE",
  "unlock30dPct": 0,
  "nextUnlock": "بدون عرضه قفل‌شده",
  "fundamental": 39.1
 },
 {
  "rank": 151,
  "symbol": "RSR",
  "name": "ریزرو رایتس",
  "category": "RWA",
  "price": 0.004,
  "change24h": 8.63,
  "atr": 0.000264,
  "backers": [
   "Coinbase Ventures"
  ],
  "unlockKind": "LINEAR",
  "unlock30dPct": 0.5,
  "nextUnlock": "آزادسازی خطی؛ حدود ۰٫۵٪ در ۳۰ روز",
  "fundamental": 34.6
 },
 {
  "rank": 152,
  "symbol": "ZEN",
  "name": "هورایزن",
  "category": "L1",
  "price": 9,
  "change24h": 1.15,
  "atr": 0.46656,
  "backers": [],
  "unlockKind": "LINEAR",
  "unlock30dPct": 0.2,
  "nextUnlock": "آزادسازی خطی؛ حدود ۰٫۲٪ در ۳۰ روز",
  "fundamental": 28.2
 },
 {
  "rank": 153,
  "symbol": "QTUM",
  "name": "کوانتوم",
  "category": "L1",
  "price": 1.8,
  "change24h": 3.21,
  "atr": 0.09504,
  "backers": [],
  "unlockKind": "NONE",
  "unlock30dPct": 0,
  "nextUnlock": "بدون عرضه قفل‌شده",
  "fundamental": 35.9
 },
 {
  "rank": 154,
  "symbol": "JASMY",
  "name": "جسمی",
  "category": "DePIN",
  "price": 0.009,
  "change24h": 0.83,
  "atr": 0.00057474,
  "backers": [],
  "unlockKind": "LINEAR",
  "unlock30dPct": 0.4,
  "nextUnlock": "آزادسازی خطی؛ حدود ۰٫۴٪ در ۳۰ روز",
  "fundamental": 26.3
 },
 {
  "rank": 155,
  "symbol": "CKB",
  "name": "نروس",
  "category": "L1",
  "price": 0.0028,
  "change24h": 0.9,
  "atr": 0.000115584,
  "backers": [
   "Polychain",
   "Sequoia China"
  ],
  "unlockKind": "LINEAR",
  "unlock30dPct": 0.3,
  "nextUnlock": "آزادسازی خطی؛ حدود ۰٫۳٪ در ۳۰ روز",
  "fundamental": 36.1
 },
 {
  "rank": 156,
  "symbol": "AUDIO",
  "name": "آدیوس",
  "category": "Social",
  "price": 0.04,
  "change24h": 1.73,
  "atr": 0.002756,
  "backers": [
   "General Catalyst",
   "Pantera"
  ],
  "unlockKind": "NONE",
  "unlock30dPct": 0,
  "nextUnlock": "بدون عرضه قفل‌شده",
  "fundamental": 44.8
 },
 {
  "rank": 157,
  "symbol": "ENJ",
  "name": "انجین",
  "category": "Gaming",
  "price": 0.04,
  "change24h": -2.84,
  "atr": 0.0026384,
  "backers": [],
  "unlockKind": "NONE",
  "unlock30dPct": 0,
  "nextUnlock": "بدون عرضه قفل‌شده",
  "fundamental": 35.7
 },
 {
  "rank": 158,
  "symbol": "ILV",
  "name": "ایلوویوم",
  "category": "Gaming",
  "price": 9,
  "change24h": -4.73,
  "atr": 0.63648,
  "backers": [
   "Framework"
  ],
  "unlockKind": "LINEAR",
  "unlock30dPct": 0.7,
  "nextUnlock": "آزادسازی خطی؛ حدود ۰٫۷٪ در ۳۰ روز",
  "fundamental": 32.3
 },
 {
  "rank": 159,
  "symbol": "YGG",
  "name": "ییلد گیلد گیمز",
  "category": "Gaming",
  "price": 0.1,
  "change24h": 7.57,
  "atr": 0.006324,
  "backers": [
   "a16z"
  ],
  "unlockKind": "LINEAR",
  "unlock30dPct": 0.8,
  "nextUnlock": "آزادسازی خطی؛ حدود ۰٫۸٪ در ۳۰ روز",
  "fundamental": 31.4
 },
 {
  "rank": 160,
  "symbol": "MAGIC",
  "name": "مجیک",
  "category": "Gaming",
  "price": 0.12,
  "change24h": -5.14,
  "atr": 0.0079152,
  "backers": [],
  "unlockKind": "LINEAR",
  "unlock30dPct": 0.6,
  "nextUnlock": "آزادسازی خطی؛ حدود ۰٫۶٪ در ۳۰ روز",
  "fundamental": 24.1
 },
 {
  "rank": 161,
  "symbol": "PRIME",
  "name": "اکو پرایم",
  "category": "Gaming",
  "price": 1,
  "change24h": -8.1,
  "atr": 0.068,
  "backers": [],
  "unlockKind": "CLIFF",
  "unlock30dPct": 1.0,
  "nextUnlock": "آنلاک ۱٫۰٪ از عرضه در ۳۰ روز آینده",
  "fundamental": 20.4
 },
 {
  "rank": 162,
  "symbol": "BIGTIME",
  "name": "بیگ تایم",
  "category": "Gaming",
  "price": 0.03,
  "change24h": -1.08,
  "atr": 0.0020196,
  "backers": [],
  "unlockKind": "LINEAR",
  "unlock30dPct": 1.0,
  "nextUnlock": "آزادسازی خطی؛ حدود ۱٫۰٪ در ۳۰ روز",
  "fundamental": 20.4
 },
 {
  "rank": 163,
  "symbol": "GMT",
  "name": "استپن",
  "category": "Gaming",
  "price": 0.02,
  "change24h": 5.21,
  "atr": 0.0013464,
  "backers": [
   "Binance Labs",
   "Sequoia China"
  ],
  "unlockKind": "LINEAR",
  "unlock30dPct": 0.5,
  "nextUnlock": "آزادسازی خطی؛ حدود ۰٫۵٪ در ۳۰ روز",
  "fundamental": 33.8
 },
 {
  "rank": 164,
  "symbol": "STG",
  "name": "استارگیت",
  "category": "Infra",
  "price": 0.15,
  "change24h": -2.45,
  "atr": 0.010323,
  "backers": [],
  "unlockKind": "NONE",
  "unlock30dPct": 0,
  "nextUnlock": "بدون عرضه قفل‌شده",
  "fundamental": 35.3
 },
 {
  "rank": 165,
  "symbol": "ID",
  "name": "اسپیس آی‌دی",
  "category": "Infra",
  "price": 0.1,
  "change24h": -2.75,
  "atr": 0.00589,
  "backers": [
   "Binance Labs"
  ],
  "unlockKind": "CLIFF",
  "unlock30dPct": 1.4,
  "nextUnlock": "آنلاک ۱٫۴٪ از عرضه در ۳۰ روز آینده",
  "fundamental": 25.6
 },
 {
  "rank": 166,
  "symbol": "EDU",
  "name": "اپن کمپس",
  "category": "Social",
  "price": 0.13,
  "change24h": 6.15,
  "atr": 0.007774,
  "backers": [
   "Binance Labs"
  ],
  "unlockKind": "CLIFF",
  "unlock30dPct": 1.3,
  "nextUnlock": "آنلاک ۱٫۳٪ از عرضه در ۳۰ روز آینده",
  "fundamental": 26.5
 },
 {
  "rank": 167,
  "symbol": "CYBER",
  "name": "سایبر",
  "category": "Social",
  "price": 0.9,
  "change24h": -1.62,
  "atr": 0.053235,
  "backers": [
   "Binance Labs",
   "Animoca Brands"
  ],
  "unlockKind": "CLIFF",
  "unlock30dPct": 1.5,
  "nextUnlock": "آنلاک ۱٫۵٪ از عرضه در ۳۰ روز آینده",
  "fundamental": 24.6
 },
 {
  "rank": 168,
  "symbol": "XAI",
  "name": "ایکس‌ای‌آی",
  "category": "Gaming",
  "price": 0.03,
  "change24h": -7.56,
  "atr": 0.0019788,
  "backers": [],
  "unlockKind": "CLIFF",
  "unlock30dPct": 2.0,
  "nextUnlock": "آنلاک ۲٫۰٪ از عرضه در ۳۰ روز آینده",
  "fundamental": 11.0
 },
 {
  "rank": 169,
  "symbol": "RDNT",
  "name": "رادیانت",
  "category": "DeFi",
  "price": 0.015,
  "change24h": 5.1,
  "atr": 0.000954,
  "backers": [
   "Binance Labs"
  ],
  "unlockKind": "LINEAR",
  "unlock30dPct": 0.7,
  "nextUnlock": "آزادسازی خطی؛ حدود ۰٫۷٪ در ۳۰ روز",
  "fundamental": 31.7
 },
 {
  "rank": 170,
  "symbol": "WOO",
  "name": "وو",
  "category": "Exchange",
  "price": 0.03,
  "change24h": -3.35,
  "atr": 0.0009345,
  "backers": [],
  "unlockKind": "LINEAR",
  "unlock30dPct": 0.4,
  "nextUnlock": "آزادسازی خطی؛ حدود ۰٫۴٪ در ۳۰ روز",
  "fundamental": 25.3
 },
 {
  "rank": 171,
  "symbol": "TNSR",
  "name": "تنسور",
  "category": "NFT",
  "price": 0.1,
  "change24h": -2.29,
  "atr": 0.00707,
  "backers": [
   "Placeholder"
  ],
  "unlockKind": "CLIFF",
  "unlock30dPct": 1.8,
  "nextUnlock": "آنلاک ۱٫۸٪ از عرضه در ۳۰ روز آینده",
  "fundamental": 15.7
 },
 {
  "rank": 172,
  "symbol": "SAGA",
  "name": "ساگا",
  "category": "Infra",
  "price": 0.1,
  "change24h": 3.39,
  "atr": 0.005456,
  "backers": [
   "Placeholder",
   "Samsung Next"
  ],
  "unlockKind": "CLIFF",
  "unlock30dPct": 2.0,
  "nextUnlock": "آنلاک ۲٫۰٪ از عرضه در ۳۰ روز آینده",
  "fundamental": 13.8
 },
 {
  "rank": 173,
  "symbol": "REZ",
  "name": "رنزو",
  "category": "LSD",
  "price": 0.008,
  "change24h": -5.46,
  "atr": 0.000504,
  "backers": [
   "Binance Labs"
  ],
  "unlockKind": "CLIFF",
  "unlock30dPct": 2.1,
  "nextUnlock": "آنلاک ۲٫۱٪ از عرضه در ۳۰ روز آینده",
  "fundamental": 18.9
 },
 {
  "rank": 174,
  "symbol": "BB",
  "name": "بونس‌بیت",
  "category": "BTCFi",
  "price": 0.08,
  "change24h": 9.51,
  "atr": 0.005992,
  "backers": [
   "Binance Labs"
  ],
  "unlockKind": "CLIFF",
  "unlock30dPct": 1.9,
  "nextUnlock": "آنلاک ۱٫۹٪ از عرضه در ۳۰ روز آینده",
  "fundamental": 20.6
 },
 {
  "rank": 175,
  "symbol": "LISTA",
  "name": "لیستا",
  "category": "LSD",
  "price": 0.2,
  "change24h": 6.5,
  "atr": 0.01104,
  "backers": [
   "Binance Labs"
  ],
  "unlockKind": "CLIFF",
  "unlock30dPct": 1.2,
  "nextUnlock": "آنلاک ۱٫۲٪ از عرضه در ۳۰ روز آینده",
  "fundamental": 26.9
 },
 {
  "rank": 176,
  "symbol": "MOVE",
  "name": "موومنت",
  "category": "L2",
  "price": 0.06,
  "change24h": -0.9,
  "atr": 0.002958,
  "backers": [
   "Polychain"
  ],
  "unlockKind": "CLIFF",
  "unlock30dPct": 2.4,
  "nextUnlock": "آنلاک ۲٫۴٪ از عرضه در ۳۰ روز آینده",
  "fundamental": 16.0
 },
 {
  "rank": 177,
  "symbol": "ME",
  "name": "مجیک ادن",
  "category": "NFT",
  "price": 0.4,
  "change24h": 9.84,
  "atr": 0.03052,
  "backers": [
   "Paradigm"
  ],
  "unlockKind": "CLIFF",
  "unlock30dPct": 2.0,
  "nextUnlock": "آنلاک ۲٫۰٪ از عرضه در ۳۰ روز آینده",
  "fundamental": 19.5
 },
 {
  "rank": 178,
  "symbol": "USUAL",
  "name": "یوژوال",
  "category": "RWA",
  "price": 0.03,
  "change24h": 3.74,
  "atr": 0.00153,
  "backers": [],
  "unlockKind": "CLIFF",
  "unlock30dPct": 2.6,
  "nextUnlock": "آنلاک ۲٫۶٪ از عرضه در ۳۰ روز آینده",
  "fundamental": 5.1
 },
 {
  "rank": 179,
  "symbol": "VANA",
  "name": "وانا",
  "category": "AI",
  "price": 3,
  "change24h": -2.47,
  "atr": 0.2037,
  "backers": [
   "Paradigm",
   "Polychain"
  ],
  "unlockKind": "CLIFF",
  "unlock30dPct": 1.7,
  "nextUnlock": "آنلاک ۱٫۷٪ از عرضه در ۳۰ روز آینده",
  "fundamental": 28.1
 },
 {
  "rank": 180,
  "symbol": "BIO",
  "name": "بیو پروتکل",
  "category": "DeSci",
  "price": 0.06,
  "change24h": 7.09,
  "atr": 0.00432,
  "backers": [
   "Binance Labs"
  ],
  "unlockKind": "CLIFF",
  "unlock30dPct": 1.8,
  "nextUnlock": "آنلاک ۱٫۸٪ از عرضه در ۳۰ روز آینده",
  "fundamental": 21.2
 },
 {
  "rank": 181,
  "symbol": "S",
  "name": "سونیک",
  "category": "L1",
  "price": 0.1,
  "change24h": -0.76,
  "atr": 0.004416,
  "backers": [],
  "unlockKind": "LINEAR",
  "unlock30dPct": 0.6,
  "nextUnlock": "آزادسازی خطی؛ حدود ۰٫۶٪ در ۳۰ روز",
  "fundamental": 22.9
 },
 {
  "rank": 182,
  "symbol": "BERA",
  "name": "براچین",
  "category": "L1",
  "price": 1.0,
  "change24h": 4.54,
  "atr": 0.05376,
  "backers": [
   "Polychain",
   "Framework"
  ],
  "unlockKind": "CLIFF",
  "unlock30dPct": 2.6,
  "nextUnlock": "آنلاک ۲٫۶٪ از عرضه در ۳۰ روز آینده",
  "fundamental": 19.9
 },
 {
  "rank": 183,
  "symbol": "IP",
  "name": "استوری",
  "category": "Infra",
  "price": 3.5,
  "change24h": -7.86,
  "atr": 0.22568,
  "backers": [
   "a16z",
   "Polychain"
  ],
  "unlockKind": "CLIFF",
  "unlock30dPct": 2.2,
  "nextUnlock": "آنلاک ۲٫۲٪ از عرضه در ۳۰ روز آینده",
  "fundamental": 23.4
 },
 {
  "rank": 184,
  "symbol": "KAITO",
  "name": "کایتو",
  "category": "AI",
  "price": 0.9,
  "change24h": -5.92,
  "atr": 0.06678,
  "backers": [
   "Dragonfly",
   "Sequoia"
  ],
  "unlockKind": "CLIFF",
  "unlock30dPct": 1.9,
  "nextUnlock": "آنلاک ۱٫۹٪ از عرضه در ۳۰ روز آینده",
  "fundamental": 26.1
 },
 {
  "rank": 185,
  "symbol": "LAYER",
  "name": "سولیر",
  "category": "Infra",
  "price": 0.25,
  "change24h": -5.67,
  "atr": 0.013795,
  "backers": [
   "Polychain"
  ],
  "unlockKind": "CLIFF",
  "unlock30dPct": 2.0,
  "nextUnlock": "آنلاک ۲٫۰٪ از عرضه در ۳۰ روز آینده",
  "fundamental": 19.1
 },
 {
  "rank": 186,
  "symbol": "INIT",
  "name": "اینیشیا",
  "category": "Infra",
  "price": 0.13,
  "change24h": 0.81,
  "atr": 0.0073346,
  "backers": [
   "Delphi Digital"
  ],
  "unlockKind": "CLIFF",
  "unlock30dPct": 2.1,
  "nextUnlock": "آنلاک ۲٫۱٪ از عرضه در ۳۰ روز آینده",
  "fundamental": 12.2
 },
 {
  "rank": 187,
  "symbol": "PLUME",
  "name": "پلوم",
  "category": "RWA",
  "price": 0.03,
  "change24h": -0.59,
  "atr": 0.001584,
  "backers": [
   "Galaxy",
   "Haun Ventures"
  ],
  "unlockKind": "CLIFF",
  "unlock30dPct": 2.3,
  "nextUnlock": "آنلاک ۲٫۳٪ از عرضه در ۳۰ روز آینده",
  "fundamental": 10.3
 },
 {
  "rank": 188,
  "symbol": "WLFI",
  "name": "ورلد لیبرتی",
  "category": "DeFi",
  "price": 0.15,
  "change24h": 2.32,
  "atr": 0.00891,
  "backers": [],
  "unlockKind": "CLIFF",
  "unlock30dPct": 0.0,
  "nextUnlock": "آنلاک بعدی بیش از ۳۰ روز دیگر",
  "fundamental": 28.0
 },
 {
  "rank": 189,
  "symbol": "ASTER",
  "name": "استر",
  "category": "DeFi",
  "price": 1.1,
  "change24h": 3.31,
  "atr": 0.0561,
  "backers": [
   "YZi Labs"
  ],
  "unlockKind": "CLIFF",
  "unlock30dPct": 1.5,
  "nextUnlock": "آنلاک ۱٫۵٪ از عرضه در ۳۰ روز آینده",
  "fundamental": 23.4
 },
 {
  "rank": 190,
  "symbol": "LINEA",
  "name": "لینیا",
  "category": "L2",
  "price": 0.012,
  "change24h": 5.02,
  "atr": 0.00061944,
  "backers": [
   "Consensys"
  ],
  "unlockKind": "CLIFF",
  "unlock30dPct": 2.7,
  "nextUnlock": "آنلاک ۲٫۷٪ از عرضه در ۳۰ روز آینده",
  "fundamental": 6.6
 },
 {
  "rank": 191,
  "symbol": "XPL",
  "name": "پلازما",
  "category": "L1",
  "price": 0.25,
  "change24h": 1.32,
  "atr": 0.01344,
  "backers": [
   "Founders Fund",
   "Framework",
   "Bitfinex"
  ],
  "unlockKind": "CLIFF",
  "unlock30dPct": 1.0,
  "nextUnlock": "آنلاک ۱٫۰٪ از عرضه در ۳۰ روز آینده",
  "fundamental": 33.8
 },
 {
  "rank": 192,
  "symbol": "XDC",
  "name": "ایکس‌دی‌سی",
  "category": "RWA",
  "price": 0.05,
  "change24h": -7.75,
  "atr": 0.0033,
  "backers": [],
  "unlockKind": "NONE",
  "unlock30dPct": 0,
  "nextUnlock": "بدون عرضه قفل‌شده",
  "fundamental": 33.8
 },
 {
  "rank": 193,
  "symbol": "FLR",
  "name": "فلر",
  "category": "Oracle",
  "price": 0.013,
  "change24h": -5.72,
  "atr": 0.0007007,
  "backers": [],
  "unlockKind": "LINEAR",
  "unlock30dPct": 0.6,
  "nextUnlock": "آزادسازی خطی؛ حدود ۰٫۶٪ در ۳۰ روز",
  "fundamental": 22.3
 },
 {
  "rank": 194,
  "symbol": "AERO",
  "name": "ایرودروم",
  "category": "DeFi",
  "price": 0.7,
  "change24h": -2.94,
  "atr": 0.03654,
  "backers": [],
  "unlockKind": "LINEAR",
  "unlock30dPct": 1.0,
  "nextUnlock": "آزادسازی خطی؛ حدود ۱٫۰٪ در ۳۰ روز",
  "fundamental": 18.7
 },
 {
  "rank": 195,
  "symbol": "SKY",
  "name": "اسکای (میکر)",
  "category": "DeFi",
  "price": 0.06,
  "change24h": -6.23,
  "atr": 0.003888,
  "backers": [
   "a16z",
   "Paradigm"
  ],
  "unlockKind": "NONE",
  "unlock30dPct": 0,
  "nextUnlock": "بدون عرضه قفل‌شده",
  "fundamental": 48.6
 },
 {
  "rank": 196,
  "symbol": "MORPHO",
  "name": "مورفو",
  "category": "DeFi",
  "price": 1.6,
  "change24h": 4.06,
  "atr": 0.10656,
  "backers": [
   "a16z",
   "Variant"
  ],
  "unlockKind": "CLIFF",
  "unlock30dPct": 1.0,
  "nextUnlock": "آنلاک ۱٫۰٪ از عرضه در ۳۰ روز آینده",
  "fundamental": 27.6
 },
 {
  "rank": 197,
  "symbol": "SYRUP",
  "name": "میپل",
  "category": "RWA",
  "price": 0.4,
  "change24h": 8.94,
  "atr": 0.02304,
  "backers": [],
  "unlockKind": "LINEAR",
  "unlock30dPct": 0.3,
  "nextUnlock": "آزادسازی خطی؛ حدود ۰٫۳٪ در ۳۰ روز",
  "fundamental": 24.8
 },
 {
  "rank": 198,
  "symbol": "NEXO",
  "name": "نکسو",
  "category": "CeFi",
  "price": 1.1,
  "change24h": 1.56,
  "atr": 0.044055,
  "backers": [],
  "unlockKind": "NONE",
  "unlock30dPct": 0,
  "nextUnlock": "بدون عرضه قفل‌شده",
  "fundamental": 33.5
 },
 {
  "rank": 199,
  "symbol": "CRO",
  "name": "کرونوس",
  "category": "Exchange",
  "price": 0.11,
  "change24h": 3.45,
  "atr": 0.0038885,
  "backers": [],
  "unlockKind": "LINEAR",
  "unlock30dPct": 0.5,
  "nextUnlock": "آزادسازی خطی؛ حدود ۰٫۵٪ در ۳۰ روز",
  "fundamental": 22.9
 },
 {
  "rank": 200,
  "symbol": "DASH",
  "name": "دش",
  "category": "Payments",
  "price": 45,
  "change24h": 7.4,
  "atr": 2.16675,
  "backers": [],
  "unlockKind": "LINEAR",
  "unlock30dPct": 0.3,
  "nextUnlock": "آزادسازی خطی؛ حدود ۰٫۳٪ در ۳۰ روز",
  "fundamental": 24.7
 }
];
