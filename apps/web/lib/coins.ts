export interface CoinScores {
  fundamental: number;
  technical: number;
  derivatives: number;
  news: number;
  sentiment: number;
}

export interface CoinRow {
  rank: number;
  symbol: string;
  name: string;
  price: number;
  change24h: number;
  atr: number;
  backers: string[];
  nextUnlock: string;
  scores: CoinScores;
  histAccuracy: number;
}

/** نمونهٔ ۲۰۰ کوین. قیمت‌ها زنده نیستند و فقط برای داشبورد نمایشی‌اند. */
export const SAMPLE_COINS: CoinRow[] = [
  {
    "rank": 1,
    "symbol": "BTC",
    "name": "بیت‌کوین",
    "price": 92400,
    "change24h": 2.8,
    "atr": 1350,
    "backers": [
      "BlackRock ETF",
      "Fidelity",
      "MicroStrategy"
    ],
    "nextUnlock": "بدون آنلاک تیم (استخراج تدریجی)",
    "scores": {
      "fundamental": 92,
      "technical": 84,
      "derivatives": 78,
      "news": 81,
      "sentiment": 70
    },
    "histAccuracy": 82
  },
  {
    "rank": 2,
    "symbol": "ETH",
    "name": "اتریوم",
    "price": 3420,
    "change24h": 1.9,
    "atr": 78,
    "backers": [
      "Ethereum Foundation",
      "Consensys",
      "Paradigm"
    ],
    "nextUnlock": "بدون آنلاک قفل‌شده",
    "scores": {
      "fundamental": 89,
      "technical": 76,
      "derivatives": 74,
      "news": 75,
      "sentiment": 68
    },
    "histAccuracy": 79
  },
  {
    "rank": 3,
    "symbol": "XRP",
    "name": "ریپل",
    "price": 0.251189,
    "change24h": 7.6,
    "atr": 0.00301427,
    "backers": [
      "a16z",
      "Dragonfly"
    ],
    "nextUnlock": "بدون آنلاک قفل‌شده در ۹۰ روز آینده",
    "scores": {
      "fundamental": 56,
      "technical": 49,
      "derivatives": 75,
      "news": 54,
      "sentiment": 50
    },
    "histAccuracy": 82
  },
  {
    "rank": 4,
    "symbol": "BNB",
    "name": "بایننس کوین",
    "price": 0.048978,
    "change24h": 5.39,
    "atr": 0.00151832,
    "backers": [
      "Jump Crypto",
      "Pantera"
    ],
    "nextUnlock": "آزادسازی خطی ماهانه",
    "scores": {
      "fundamental": 92,
      "technical": 58,
      "derivatives": 51,
      "news": 56,
      "sentiment": 48
    },
    "histAccuracy": 69
  },
  {
    "rank": 5,
    "symbol": "SOL",
    "name": "سولانا",
    "price": 218.5,
    "change24h": 5.4,
    "atr": 8.2,
    "backers": [
      "a16z",
      "Polychain Capital",
      "Multicoin"
    ],
    "nextUnlock": "۱.۲٪ در ۴۵ روز آینده",
    "scores": {
      "fundamental": 84,
      "technical": 88,
      "derivatives": 82,
      "news": 86,
      "sentiment": 64
    },
    "histAccuracy": 80
  },
  {
    "rank": 6,
    "symbol": "USDT",
    "name": "تتر",
    "price": 1.0,
    "change24h": 0.01,
    "atr": 0.0008,
    "backers": [
      "Tether",
      "Cantor"
    ],
    "nextUnlock": "استیبل‌کوین؛ بدون برنامه آنلاک",
    "scores": {
      "fundamental": 50,
      "technical": 50,
      "derivatives": 50,
      "news": 50,
      "sentiment": 50
    },
    "histAccuracy": 70
  },
  {
    "rank": 7,
    "symbol": "DOGE",
    "name": "دوج‌کوین",
    "price": 10.4713,
    "change24h": 4.22,
    "atr": 0.3560242,
    "backers": [
      "Polychain",
      "Framework"
    ],
    "nextUnlock": "۱.۱٪ در ۶۰ روز آینده",
    "scores": {
      "fundamental": 35,
      "technical": 57,
      "derivatives": 90,
      "news": 32,
      "sentiment": 57
    },
    "histAccuracy": 80
  },
  {
    "rank": 8,
    "symbol": "ADA",
    "name": "کاردانو",
    "price": 12589.25,
    "change24h": -2.7,
    "atr": 276.9635,
    "backers": [
      "a16z",
      "Framework"
    ],
    "nextUnlock": "بدون آنلاک قفل‌شده در ۹۰ روز آینده",
    "scores": {
      "fundamental": 75,
      "technical": 89,
      "derivatives": 89,
      "news": 87,
      "sentiment": 35
    },
    "histAccuracy": 60
  },
  {
    "rank": 9,
    "symbol": "TRX",
    "name": "ترون",
    "price": 0.016596,
    "change24h": -2.58,
    "atr": 0.00056426,
    "backers": [
      "Polychain",
      "Multicoin"
    ],
    "nextUnlock": "۱.۱٪ در ۶۰ روز آینده",
    "scores": {
      "fundamental": 30,
      "technical": 94,
      "derivatives": 42,
      "news": 84,
      "sentiment": 58
    },
    "histAccuracy": 72
  },
  {
    "rank": 10,
    "symbol": "AVAX",
    "name": "آوالانچ",
    "price": 0.524807,
    "change24h": 2.92,
    "atr": 0.01259537,
    "backers": [
      "Polychain",
      "Multicoin"
    ],
    "nextUnlock": "۱.۱٪ در ۶۰ روز آینده",
    "scores": {
      "fundamental": 33,
      "technical": 37,
      "derivatives": 44,
      "news": 82,
      "sentiment": 86
    },
    "histAccuracy": 62
  },
  {
    "rank": 11,
    "symbol": "SHIB",
    "name": "شیبا",
    "price": 181.97,
    "change24h": -7.04,
    "atr": 5.09516,
    "backers": [
      "Binance Labs",
      "a16z"
    ],
    "nextUnlock": "۰.۴٪ در ۳۰ روز آینده",
    "scores": {
      "fundamental": 76,
      "technical": 73,
      "derivatives": 45,
      "news": 37,
      "sentiment": 35
    },
    "histAccuracy": 82
  },
  {
    "rank": 12,
    "symbol": "TON",
    "name": "تون‌کوین",
    "price": 67.6083,
    "change24h": 8.03,
    "atr": 1.0141245,
    "backers": [
      "Multicoin",
      "a16z"
    ],
    "nextUnlock": "۲.۰٪ در ۹۰ روز آینده",
    "scores": {
      "fundamental": 62,
      "technical": 87,
      "derivatives": 85,
      "news": 65,
      "sentiment": 77
    },
    "histAccuracy": 61
  },
  {
    "rank": 13,
    "symbol": "DOT",
    "name": "پولکادات",
    "price": 19.4984,
    "change24h": -3.51,
    "atr": 0.4094664,
    "backers": [
      "Jump Crypto",
      "Pantera"
    ],
    "nextUnlock": "آزادسازی خطی ماهانه",
    "scores": {
      "fundamental": 48,
      "technical": 62,
      "derivatives": 28,
      "news": 63,
      "sentiment": 47
    },
    "histAccuracy": 67
  },
  {
    "rank": 14,
    "symbol": "LINK",
    "name": "چین‌لینک",
    "price": 24.6,
    "change24h": -1.1,
    "atr": 0.95,
    "backers": [
      "Framework Ventures",
      "SWIFT Pilot Partners"
    ],
    "nextUnlock": "۰.۸٪ فصلی",
    "scores": {
      "fundamental": 90,
      "technical": 62,
      "derivatives": 58,
      "news": 72,
      "sentiment": 71
    },
    "histAccuracy": 76
  },
  {
    "rank": 15,
    "symbol": "POL",
    "name": "پالیگان",
    "price": 6760.83,
    "change24h": -5.97,
    "atr": 101.41245,
    "backers": [
      "Multicoin",
      "Framework"
    ],
    "nextUnlock": "۲.۰٪ در ۹۰ روز آینده",
    "scores": {
      "fundamental": 51,
      "technical": 60,
      "derivatives": 28,
      "news": 66,
      "sentiment": 64
    },
    "histAccuracy": 77
  },
  {
    "rank": 16,
    "symbol": "BCH",
    "name": "بیت‌کوین کش",
    "price": 7.9433,
    "change24h": 7.6,
    "atr": 0.0953196,
    "backers": [
      "a16z",
      "Dragonfly"
    ],
    "nextUnlock": "بدون آنلاک قفل‌شده در ۹۰ روز آینده",
    "scores": {
      "fundamental": 66,
      "technical": 63,
      "derivatives": 54,
      "news": 94,
      "sentiment": 72
    },
    "histAccuracy": 82
  },
  {
    "rank": 17,
    "symbol": "LTC",
    "name": "لایت‌کوین",
    "price": 0.346737,
    "change24h": 5.24,
    "atr": 0.00554779,
    "backers": [
      "Pantera",
      "Jump Crypto"
    ],
    "nextUnlock": "آزادسازی خطی ماهانه",
    "scores": {
      "fundamental": 54,
      "technical": 34,
      "derivatives": 49,
      "news": 93,
      "sentiment": 28
    },
    "histAccuracy": 70
  },
  {
    "rank": 18,
    "symbol": "UNI",
    "name": "یونی‌سواپ",
    "price": 4786.3,
    "change24h": -5.62,
    "atr": 239.315,
    "backers": [
      "Dragonfly",
      "Jump Crypto"
    ],
    "nextUnlock": "۲.۰٪ در ۹۰ روز آینده",
    "scores": {
      "fundamental": 84,
      "technical": 48,
      "derivatives": 52,
      "news": 83,
      "sentiment": 89
    },
    "histAccuracy": 80
  },
  {
    "rank": 19,
    "symbol": "ATOM",
    "name": "کازماس",
    "price": 1.122,
    "change24h": -4.25,
    "atr": 0.030294,
    "backers": [
      "Coinbase Ventures",
      "Polychain"
    ],
    "nextUnlock": "بدون آنلاک قفل‌شده در ۹۰ روز آینده",
    "scores": {
      "fundamental": 41,
      "technical": 75,
      "derivatives": 62,
      "news": 32,
      "sentiment": 77
    },
    "histAccuracy": 73
  },
  {
    "rank": 20,
    "symbol": "XLM",
    "name": "استلار",
    "price": 208.93,
    "change24h": -4.98,
    "atr": 7.10362,
    "backers": [
      "Polychain",
      "Paradigm"
    ],
    "nextUnlock": "۱.۱٪ در ۶۰ روز آینده",
    "scores": {
      "fundamental": 41,
      "technical": 60,
      "derivatives": 73,
      "news": 54,
      "sentiment": 94
    },
    "histAccuracy": 88
  },
  {
    "rank": 21,
    "symbol": "NEAR",
    "name": "نیر",
    "price": 58.8844,
    "change24h": -2.03,
    "atr": 2.8853356,
    "backers": [
      "Framework",
      "Polychain"
    ],
    "nextUnlock": "۱.۱٪ در ۶۰ روز آینده",
    "scores": {
      "fundamental": 86,
      "technical": 57,
      "derivatives": 42,
      "news": 62,
      "sentiment": 80
    },
    "histAccuracy": 63
  },
  {
    "rank": 22,
    "symbol": "APT",
    "name": "آپتوس",
    "price": 0.125893,
    "change24h": 1.8,
    "atr": 0.00402858,
    "backers": [
      "a16z",
      "Framework"
    ],
    "nextUnlock": "بدون آنلاک قفل‌شده در ۹۰ روز آینده",
    "scores": {
      "fundamental": 41,
      "technical": 49,
      "derivatives": 29,
      "news": 74,
      "sentiment": 70
    },
    "histAccuracy": 86
  },
  {
    "rank": 23,
    "symbol": "ICP",
    "name": "اینترنت کامپیوتر",
    "price": 0.051286,
    "change24h": 9.91,
    "atr": 0.0022053,
    "backers": [
      "Paradigm",
      "Framework"
    ],
    "nextUnlock": "۰.۴٪ در ۳۰ روز آینده",
    "scores": {
      "fundamental": 82,
      "technical": 82,
      "derivatives": 68,
      "news": 56,
      "sentiment": 34
    },
    "histAccuracy": 73
  },
  {
    "rank": 24,
    "symbol": "FIL",
    "name": "فایل‌کوین",
    "price": 10.7152,
    "change24h": 8.23,
    "atr": 0.375032,
    "backers": [
      "Multicoin",
      "Jump Crypto"
    ],
    "nextUnlock": "۲.۰٪ در ۹۰ روز آینده",
    "scores": {
      "fundamental": 92,
      "technical": 42,
      "derivatives": 87,
      "news": 57,
      "sentiment": 46
    },
    "histAccuracy": 81
  },
  {
    "rank": 25,
    "symbol": "ETC",
    "name": "اتریوم کلاسیک",
    "price": 4.8978,
    "change24h": 9.39,
    "atr": 0.1518318,
    "backers": [
      "Jump Crypto",
      "Pantera"
    ],
    "nextUnlock": "آزادسازی خطی ماهانه",
    "scores": {
      "fundamental": 77,
      "technical": 91,
      "derivatives": 44,
      "news": 30,
      "sentiment": 85
    },
    "histAccuracy": 61
  },
  {
    "rank": 26,
    "symbol": "HBAR",
    "name": "هدرا",
    "price": 0.199526,
    "change24h": 3.0,
    "atr": 0.00638483,
    "backers": [
      "a16z",
      "Framework"
    ],
    "nextUnlock": "بدون آنلاک قفل‌شده در ۹۰ روز آینده",
    "scores": {
      "fundamental": 44,
      "technical": 92,
      "derivatives": 53,
      "news": 34,
      "sentiment": 61
    },
    "histAccuracy": 86
  },
  {
    "rank": 27,
    "symbol": "VET",
    "name": "وی‌چین",
    "price": 0.147911,
    "change24h": -1.63,
    "atr": 0.00724764,
    "backers": [
      "Framework",
      "Polychain"
    ],
    "nextUnlock": "۱.۱٪ در ۶۰ روز آینده",
    "scores": {
      "fundamental": 63,
      "technical": 67,
      "derivatives": 75,
      "news": 45,
      "sentiment": 70
    },
    "histAccuracy": 87
  },
  {
    "rank": 28,
    "symbol": "RENDER",
    "name": "رندر",
    "price": 691.83,
    "change24h": -5.96,
    "atr": 11.06928,
    "backers": [
      "Pantera",
      "a16z"
    ],
    "nextUnlock": "آزادسازی خطی ماهانه",
    "scores": {
      "fundamental": 87,
      "technical": 82,
      "derivatives": 94,
      "news": 68,
      "sentiment": 85
    },
    "histAccuracy": 70
  },
  {
    "rank": 29,
    "symbol": "IMX",
    "name": "ایمیوتبل",
    "price": 70.7946,
    "change24h": 9.55,
    "atr": 3.3273462,
    "backers": [
      "Coinbase Ventures",
      "Jump Crypto"
    ],
    "nextUnlock": "بدون آنلاک قفل‌شده در ۹۰ روز آینده",
    "scores": {
      "fundamental": 83,
      "technical": 49,
      "derivatives": 56,
      "news": 53,
      "sentiment": 59
    },
    "histAccuracy": 77
  },
  {
    "rank": 30,
    "symbol": "INJ",
    "name": "اینجکتیو",
    "price": 83.1764,
    "change24h": -0.88,
    "atr": 3.6597616,
    "backers": [
      "Polychain",
      "Multicoin"
    ],
    "nextUnlock": "۱.۱٪ در ۶۰ روز آینده",
    "scores": {
      "fundamental": 79,
      "technical": 39,
      "derivatives": 42,
      "news": 83,
      "sentiment": 80
    },
    "histAccuracy": 82
  },
  {
    "rank": 31,
    "symbol": "OP",
    "name": "اپتیمیزم",
    "price": 8.9125,
    "change24h": -5.35,
    "atr": 0.3297625,
    "backers": [
      "Coinbase Ventures",
      "a16z"
    ],
    "nextUnlock": "بدون آنلاک قفل‌شده در ۹۰ روز آینده",
    "scores": {
      "fundamental": 92,
      "technical": 28,
      "derivatives": 44,
      "news": 57,
      "sentiment": 86
    },
    "histAccuracy": 59
  },
  {
    "rank": 32,
    "symbol": "ARB",
    "name": "آربیتروم",
    "price": 15488.17,
    "change24h": -5.61,
    "atr": 789.89667,
    "backers": [
      "Jump Crypto",
      "Polychain"
    ],
    "nextUnlock": "آزادسازی خطی ماهانه",
    "scores": {
      "fundamental": 91,
      "technical": 89,
      "derivatives": 28,
      "news": 59,
      "sentiment": 72
    },
    "histAccuracy": 73
  },
  {
    "rank": 33,
    "symbol": "MKR",
    "name": "میکر",
    "price": 8912.51,
    "change24h": 0.15,
    "atr": 240.63777,
    "backers": [
      "Coinbase Ventures",
      "Multicoin"
    ],
    "nextUnlock": "بدون آنلاک قفل‌شده در ۹۰ روز آینده",
    "scores": {
      "fundamental": 40,
      "technical": 31,
      "derivatives": 35,
      "news": 41,
      "sentiment": 61
    },
    "histAccuracy": 81
  },
  {
    "rank": 34,
    "symbol": "AAVE",
    "name": "آوه",
    "price": 0.380189,
    "change24h": 0.78,
    "atr": 0.01900945,
    "backers": [
      "Dragonfly",
      "Binance Labs"
    ],
    "nextUnlock": "۲.۰٪ در ۹۰ روز آینده",
    "scores": {
      "fundamental": 78,
      "technical": 60,
      "derivatives": 63,
      "news": 93,
      "sentiment": 88
    },
    "histAccuracy": 88
  },
  {
    "rank": 35,
    "symbol": "GRT",
    "name": "گراف",
    "price": 0.363078,
    "change24h": -7.24,
    "atr": 0.01742774,
    "backers": [
      "Binance Labs",
      "Jump Crypto"
    ],
    "nextUnlock": "۰.۴٪ در ۳۰ روز آینده",
    "scores": {
      "fundamental": 55,
      "technical": 45,
      "derivatives": 34,
      "news": 36,
      "sentiment": 71
    },
    "histAccuracy": 70
  },
  {
    "rank": 36,
    "symbol": "STX",
    "name": "استکس",
    "price": 19498.45,
    "change24h": 1.49,
    "atr": 799.43645,
    "backers": [
      "Jump Crypto",
      "Framework"
    ],
    "nextUnlock": "آزادسازی خطی ماهانه",
    "scores": {
      "fundamental": 78,
      "technical": 69,
      "derivatives": 36,
      "news": 89,
      "sentiment": 42
    },
    "histAccuracy": 71
  },
  {
    "rank": 37,
    "symbol": "SUI",
    "name": "سویی",
    "price": 1.2589,
    "change24h": 0.3,
    "atr": 0.0528738,
    "backers": [
      "a16z",
      "Coinbase Ventures"
    ],
    "nextUnlock": "بدون آنلاک قفل‌شده در ۹۰ روز آینده",
    "scores": {
      "fundamental": 92,
      "technical": 74,
      "derivatives": 29,
      "news": 68,
      "sentiment": 33
    },
    "histAccuracy": 88
  },
  {
    "rank": 38,
    "symbol": "SEI",
    "name": "سی",
    "price": 389.05,
    "change24h": 0.79,
    "atr": 19.84155,
    "backers": [
      "Jump Crypto",
      "Pantera"
    ],
    "nextUnlock": "آزادسازی خطی ماهانه",
    "scores": {
      "fundamental": 49,
      "technical": 78,
      "derivatives": 39,
      "news": 35,
      "sentiment": 79
    },
    "histAccuracy": 73
  },
  {
    "rank": 39,
    "symbol": "TIA",
    "name": "سلستیا",
    "price": 0.301995,
    "change24h": -5.32,
    "atr": 0.0120798,
    "backers": [
      "Dragonfly",
      "Pantera"
    ],
    "nextUnlock": "۲.۰٪ در ۹۰ روز آینده",
    "scores": {
      "fundamental": 49,
      "technical": 78,
      "derivatives": 42,
      "news": 51,
      "sentiment": 33
    },
    "histAccuracy": 78
  },
  {
    "rank": 40,
    "symbol": "RUNE",
    "name": "ثورچین",
    "price": 0.549541,
    "change24h": 9.94,
    "atr": 0.02527889,
    "backers": [
      "Pantera",
      "Binance Labs"
    ],
    "nextUnlock": "آزادسازی خطی ماهانه",
    "scores": {
      "fundamental": 76,
      "technical": 58,
      "derivatives": 59,
      "news": 91,
      "sentiment": 52
    },
    "histAccuracy": 84
  },
  {
    "rank": 41,
    "symbol": "ALGO",
    "name": "الگورند",
    "price": 25.704,
    "change24h": 8.11,
    "atr": 0.591192,
    "backers": [
      "Paradigm",
      "Framework"
    ],
    "nextUnlock": "۰.۴٪ در ۳۰ روز آینده",
    "scores": {
      "fundamental": 57,
      "technical": 53,
      "derivatives": 86,
      "news": 41,
      "sentiment": 55
    },
    "histAccuracy": 61
  },
  {
    "rank": 42,
    "symbol": "SAND",
    "name": "سندباکس",
    "price": 40.738,
    "change24h": -4.19,
    "atr": 1.344354,
    "backers": [
      "Paradigm",
      "Coinbase Ventures"
    ],
    "nextUnlock": "۰.۴٪ در ۳۰ روز آینده",
    "scores": {
      "fundamental": 83,
      "technical": 83,
      "derivatives": 42,
      "news": 49,
      "sentiment": 67
    },
    "histAccuracy": 63
  },
  {
    "rank": 43,
    "symbol": "MANA",
    "name": "دیکسنترالند",
    "price": 19.0546,
    "change24h": 7.98,
    "atr": 0.95273,
    "backers": [
      "Dragonfly",
      "Paradigm"
    ],
    "nextUnlock": "۲.۰٪ در ۹۰ روز آینده",
    "scores": {
      "fundamental": 32,
      "technical": 31,
      "derivatives": 41,
      "news": 71,
      "sentiment": 86
    },
    "histAccuracy": 64
  },
  {
    "rank": 44,
    "symbol": "AXS",
    "name": "اکسی اینفینیتی",
    "price": 0.097724,
    "change24h": 9.19,
    "atr": 0.00498392,
    "backers": [
      "Jump Crypto",
      "Coinbase Ventures"
    ],
    "nextUnlock": "آزادسازی خطی ماهانه",
    "scores": {
      "fundamental": 91,
      "technical": 88,
      "derivatives": 40,
      "news": 48,
      "sentiment": 67
    },
    "histAccuracy": 81
  },
  {
    "rank": 45,
    "symbol": "THETA",
    "name": "تتا",
    "price": 4466.84,
    "change24h": 3.85,
    "atr": 165.27308,
    "backers": [
      "Coinbase Ventures",
      "Jump Crypto"
    ],
    "nextUnlock": "بدون آنلاک قفل‌شده در ۹۰ روز آینده",
    "scores": {
      "fundamental": 93,
      "technical": 80,
      "derivatives": 92,
      "news": 87,
      "sentiment": 44
    },
    "histAccuracy": 83
  },
  {
    "rank": 46,
    "symbol": "EGLD",
    "name": "مولتی‌ورس‌اکس",
    "price": 100.0,
    "change24h": 0.7,
    "atr": 4.2,
    "backers": [
      "a16z",
      "Polychain"
    ],
    "nextUnlock": "بدون آنلاک قفل‌شده در ۹۰ روز آینده",
    "scores": {
      "fundamental": 53,
      "technical": 73,
      "derivatives": 87,
      "news": 74,
      "sentiment": 77
    },
    "histAccuracy": 80
  },
  {
    "rank": 47,
    "symbol": "FLOW",
    "name": "فلو",
    "price": 794.33,
    "change24h": 6.6,
    "atr": 25.41856,
    "backers": [
      "a16z",
      "Pantera"
    ],
    "nextUnlock": "بدون آنلاک قفل‌شده در ۹۰ روز آینده",
    "scores": {
      "fundamental": 55,
      "technical": 50,
      "derivatives": 41,
      "news": 79,
      "sentiment": 46
    },
    "histAccuracy": 62
  },
  {
    "rank": 48,
    "symbol": "XTZ",
    "name": "تزوس",
    "price": 109.65,
    "change24h": 0.24,
    "atr": 3.9474,
    "backers": [
      "Pantera",
      "a16z"
    ],
    "nextUnlock": "آزادسازی خطی ماهانه",
    "scores": {
      "fundamental": 84,
      "technical": 78,
      "derivatives": 94,
      "news": 60,
      "sentiment": 38
    },
    "histAccuracy": 58
  },
  {
    "rank": 49,
    "symbol": "EOS",
    "name": "ایاس",
    "price": 0.707946,
    "change24h": -1.95,
    "atr": 0.01203508,
    "backers": [
      "Coinbase Ventures",
      "Jump Crypto"
    ],
    "nextUnlock": "بدون آنلاک قفل‌شده در ۹۰ روز آینده",
    "scores": {
      "fundamental": 90,
      "technical": 74,
      "derivatives": 93,
      "news": 81,
      "sentiment": 81
    },
    "histAccuracy": 87
  },
  {
    "rank": 50,
    "symbol": "KAS",
    "name": "کسپا",
    "price": 0.134896,
    "change24h": 6.33,
    "atr": 0.00607032,
    "backers": [
      "Multicoin",
      "Jump Crypto"
    ],
    "nextUnlock": "۲.۰٪ در ۹۰ روز آینده",
    "scores": {
      "fundamental": 81,
      "technical": 88,
      "derivatives": 77,
      "news": 78,
      "sentiment": 85
    },
    "histAccuracy": 83
  },
  {
    "rank": 51,
    "symbol": "FET",
    "name": "فچ",
    "price": 10232.93,
    "change24h": -7.79,
    "atr": 337.68669,
    "backers": [
      "Paradigm",
      "Dragonfly"
    ],
    "nextUnlock": "۰.۴٪ در ۳۰ روز آینده",
    "scores": {
      "fundamental": 83,
      "technical": 79,
      "derivatives": 46,
      "news": 64,
      "sentiment": 38
    },
    "histAccuracy": 71
  },
  {
    "rank": 52,
    "symbol": "GALA",
    "name": "گالا",
    "price": 0.954993,
    "change24h": -6.32,
    "atr": 0.01909986,
    "backers": [
      "Dragonfly",
      "Binance Labs"
    ],
    "nextUnlock": "۲.۰٪ در ۹۰ روز آینده",
    "scores": {
      "fundamental": 46,
      "technical": 58,
      "derivatives": 46,
      "news": 52,
      "sentiment": 89
    },
    "histAccuracy": 58
  },
  {
    "rank": 53,
    "symbol": "CHZ",
    "name": "چیلیز",
    "price": 10471.29,
    "change24h": 9.72,
    "atr": 251.31096,
    "backers": [
      "Polychain",
      "Binance Labs"
    ],
    "nextUnlock": "۱.۱٪ در ۶۰ روز آینده",
    "scores": {
      "fundamental": 87,
      "technical": 45,
      "derivatives": 74,
      "news": 69,
      "sentiment": 53
    },
    "histAccuracy": 70
  },
  {
    "rank": 54,
    "symbol": "APE",
    "name": "ایپ‌کوین",
    "price": 0.038019,
    "change24h": 0.78,
    "atr": 0.00190095,
    "backers": [
      "Dragonfly",
      "Pantera"
    ],
    "nextUnlock": "۲.۰٪ در ۹۰ روز آینده",
    "scores": {
      "fundamental": 86,
      "technical": 87,
      "derivatives": 39,
      "news": 29,
      "sentiment": 59
    },
    "histAccuracy": 72
  },
  {
    "rank": 55,
    "symbol": "LDO",
    "name": "لیدو",
    "price": 2.6303,
    "change24h": -3.38,
    "atr": 0.0894302,
    "backers": [
      "Polychain",
      "Framework"
    ],
    "nextUnlock": "۱.۱٪ در ۶۰ روز آینده",
    "scores": {
      "fundamental": 37,
      "technical": 31,
      "derivatives": 60,
      "news": 81,
      "sentiment": 73
    },
    "histAccuracy": 80
  },
  {
    "rank": 56,
    "symbol": "CRV",
    "name": "کرو",
    "price": 380.19,
    "change24h": 6.28,
    "atr": 15.2076,
    "backers": [
      "Dragonfly",
      "Paradigm"
    ],
    "nextUnlock": "۲.۰٪ در ۹۰ روز آینده",
    "scores": {
      "fundamental": 65,
      "technical": 70,
      "derivatives": 32,
      "news": 79,
      "sentiment": 47
    },
    "histAccuracy": 86
  },
  {
    "rank": 57,
    "symbol": "SNX",
    "name": "سینتتیکس",
    "price": 10964.78,
    "change24h": -6.26,
    "atr": 285.08428,
    "backers": [
      "Pantera",
      "Jump Crypto"
    ],
    "nextUnlock": "آزادسازی خطی ماهانه",
    "scores": {
      "fundamental": 82,
      "technical": 51,
      "derivatives": 84,
      "news": 48,
      "sentiment": 52
    },
    "histAccuracy": 80
  },
  {
    "rank": 58,
    "symbol": "COMP",
    "name": "کامپاند",
    "price": 0.17378,
    "change24h": 0.94,
    "atr": 0.00451828,
    "backers": [
      "Pantera",
      "Jump Crypto"
    ],
    "nextUnlock": "آزادسازی خطی ماهانه",
    "scores": {
      "fundamental": 65,
      "technical": 93,
      "derivatives": 54,
      "news": 81,
      "sentiment": 41
    },
    "histAccuracy": 72
  },
  {
    "rank": 59,
    "symbol": "DYDX",
    "name": "دی‌وای‌دی‌ایکس",
    "price": 0.125893,
    "change24h": -1.7,
    "atr": 0.00528751,
    "backers": [
      "a16z",
      "Coinbase Ventures"
    ],
    "nextUnlock": "بدون آنلاک قفل‌شده در ۹۰ روز آینده",
    "scores": {
      "fundamental": 40,
      "technical": 60,
      "derivatives": 31,
      "news": 29,
      "sentiment": 38
    },
    "histAccuracy": 72
  },
  {
    "rank": 60,
    "symbol": "BLUR",
    "name": "بلور",
    "price": 1621.81,
    "change24h": 9.91,
    "atr": 69.73783,
    "backers": [
      "Paradigm",
      "a16z"
    ],
    "nextUnlock": "۰.۴٪ در ۳۰ روز آینده",
    "scores": {
      "fundamental": 55,
      "technical": 39,
      "derivatives": 36,
      "news": 81,
      "sentiment": 89
    },
    "histAccuracy": 65
  },
  {
    "rank": 61,
    "symbol": "PEPE",
    "name": "پپه",
    "price": 691.83,
    "change24h": -3.46,
    "atr": 17.98758,
    "backers": [
      "Pantera",
      "Binance Labs"
    ],
    "nextUnlock": "آزادسازی خطی ماهانه",
    "scores": {
      "fundamental": 31,
      "technical": 75,
      "derivatives": 73,
      "news": 58,
      "sentiment": 75
    },
    "histAccuracy": 88
  },
  {
    "rank": 62,
    "symbol": "WIF",
    "name": "داگ‌ویف‌هت",
    "price": 1.7378,
    "change24h": 6.94,
    "atr": 0.0451828,
    "backers": [
      "Pantera",
      "Framework"
    ],
    "nextUnlock": "آزادسازی خطی ماهانه",
    "scores": {
      "fundamental": 63,
      "technical": 44,
      "derivatives": 49,
      "news": 48,
      "sentiment": 67
    },
    "histAccuracy": 72
  },
  {
    "rank": 63,
    "symbol": "BONK",
    "name": "بونک",
    "price": 239.88,
    "change24h": 9.08,
    "atr": 9.5952,
    "backers": [
      "Dragonfly",
      "Jump Crypto"
    ],
    "nextUnlock": "۲.۰٪ در ۹۰ روز آینده",
    "scores": {
      "fundamental": 28,
      "technical": 30,
      "derivatives": 77,
      "news": 34,
      "sentiment": 57
    },
    "histAccuracy": 62
  },
  {
    "rank": 64,
    "symbol": "FLOKI",
    "name": "فلوکی",
    "price": 1.9055,
    "change24h": -6.02,
    "atr": 0.095275,
    "backers": [
      "Dragonfly",
      "Paradigm"
    ],
    "nextUnlock": "۲.۰٪ در ۹۰ روز آینده",
    "scores": {
      "fundamental": 31,
      "technical": 45,
      "derivatives": 51,
      "news": 62,
      "sentiment": 71
    },
    "histAccuracy": 80
  },
  {
    "rank": 65,
    "symbol": "JUP",
    "name": "ژوپیتر",
    "price": 9332.54,
    "change24h": -5.83,
    "atr": 270.64366,
    "backers": [
      "Framework",
      "Coinbase Ventures"
    ],
    "nextUnlock": "۱.۱٪ در ۶۰ روز آینده",
    "scores": {
      "fundamental": 58,
      "technical": 88,
      "derivatives": 44,
      "news": 39,
      "sentiment": 30
    },
    "histAccuracy": 59
  },
  {
    "rank": 66,
    "symbol": "WLD",
    "name": "ورلدکوین",
    "price": 0.812831,
    "change24h": -2.89,
    "atr": 0.03495173,
    "backers": [
      "Paradigm",
      "Coinbase Ventures"
    ],
    "nextUnlock": "۰.۴٪ در ۳۰ روز آینده",
    "scores": {
      "fundamental": 34,
      "technical": 46,
      "derivatives": 77,
      "news": 65,
      "sentiment": 37
    },
    "histAccuracy": 65
  },
  {
    "rank": 67,
    "symbol": "STRK",
    "name": "استارک‌نت",
    "price": 1.2023,
    "change24h": 9.78,
    "atr": 0.036069,
    "backers": [
      "Dragonfly",
      "Jump Crypto"
    ],
    "nextUnlock": "۲.۰٪ در ۹۰ روز آینده",
    "scores": {
      "fundamental": 53,
      "technical": 90,
      "derivatives": 84,
      "news": 70,
      "sentiment": 51
    },
    "histAccuracy": 76
  },
  {
    "rank": 68,
    "symbol": "PYTH",
    "name": "پایث",
    "price": 4.8978,
    "change24h": 3.39,
    "atr": 0.1518318,
    "backers": [
      "Jump Crypto",
      "Dragonfly"
    ],
    "nextUnlock": "آزادسازی خطی ماهانه",
    "scores": {
      "fundamental": 62,
      "technical": 87,
      "derivatives": 45,
      "news": 72,
      "sentiment": 77
    },
    "histAccuracy": 77
  },
  {
    "rank": 69,
    "symbol": "JTO",
    "name": "جیتو",
    "price": 891.25,
    "change24h": -6.35,
    "atr": 15.15125,
    "backers": [
      "Coinbase Ventures",
      "Multicoin"
    ],
    "nextUnlock": "بدون آنلاک قفل‌شده در ۹۰ روز آینده",
    "scores": {
      "fundamental": 43,
      "technical": 47,
      "derivatives": 67,
      "news": 83,
      "sentiment": 90
    },
    "histAccuracy": 79
  },
  {
    "rank": 70,
    "symbol": "ORDI",
    "name": "اوردی",
    "price": 0.00954993,
    "change24h": 0.68,
    "atr": 0.000382,
    "backers": [
      "Dragonfly",
      "Paradigm"
    ],
    "nextUnlock": "۲.۰٪ در ۹۰ روز آینده",
    "scores": {
      "fundamental": 56,
      "technical": 28,
      "derivatives": 82,
      "news": 88,
      "sentiment": 43
    },
    "histAccuracy": 86
  },
  {
    "rank": 71,
    "symbol": "AR",
    "name": "آرویو",
    "price": 0.00851138,
    "change24h": -2.37,
    "atr": 0.00012767,
    "backers": [
      "Multicoin",
      "Framework"
    ],
    "nextUnlock": "۲.۰٪ در ۹۰ روز آینده",
    "scores": {
      "fundamental": 35,
      "technical": 50,
      "derivatives": 71,
      "news": 57,
      "sentiment": 61
    },
    "histAccuracy": 61
  },
  {
    "rank": 72,
    "symbol": "MINA",
    "name": "مینا",
    "price": 6.3096,
    "change24h": 5.5,
    "atr": 0.2650032,
    "backers": [
      "a16z",
      "Framework"
    ],
    "nextUnlock": "بدون آنلاک قفل‌شده در ۹۰ روز آینده",
    "scores": {
      "fundamental": 52,
      "technical": 29,
      "derivatives": 57,
      "news": 92,
      "sentiment": 71
    },
    "histAccuracy": 88
  },
  {
    "rank": 73,
    "symbol": "ROSE",
    "name": "اوسیس",
    "price": 1047.13,
    "change24h": -7.28,
    "atr": 46.07372,
    "backers": [
      "Polychain",
      "Multicoin"
    ],
    "nextUnlock": "۱.۱٪ در ۶۰ روز آینده",
    "scores": {
      "fundamental": 77,
      "technical": 69,
      "derivatives": 79,
      "news": 31,
      "sentiment": 28
    },
    "histAccuracy": 58
  },
  {
    "rank": 74,
    "symbol": "ZEC",
    "name": "زی‌کش",
    "price": 0.014454,
    "change24h": 0.86,
    "atr": 0.00026017,
    "backers": [
      "Binance Labs",
      "a16z"
    ],
    "nextUnlock": "۰.۴٪ در ۳۰ روز آینده",
    "scores": {
      "fundamental": 68,
      "technical": 56,
      "derivatives": 60,
      "news": 44,
      "sentiment": 65
    },
    "histAccuracy": 88
  },
  {
    "rank": 75,
    "symbol": "DASH",
    "name": "دش",
    "price": 331.13,
    "change24h": -0.28,
    "atr": 7.94712,
    "backers": [
      "Polychain",
      "Pantera"
    ],
    "nextUnlock": "۱.۱٪ در ۶۰ روز آینده",
    "scores": {
      "fundamental": 29,
      "technical": 36,
      "derivatives": 87,
      "news": 84,
      "sentiment": 91
    },
    "histAccuracy": 78
  },
  {
    "rank": 76,
    "symbol": "XMR",
    "name": "مونرو",
    "price": 0.501187,
    "change24h": -3.1,
    "atr": 0.01102611,
    "backers": [
      "a16z",
      "Coinbase Ventures"
    ],
    "nextUnlock": "بدون آنلاک قفل‌شده در ۹۰ روز آینده",
    "scores": {
      "fundamental": 76,
      "technical": 69,
      "derivatives": 68,
      "news": 80,
      "sentiment": 72
    },
    "histAccuracy": 68
  },
  {
    "rank": 77,
    "symbol": "KAVA",
    "name": "کاوا",
    "price": 0.016982,
    "change24h": -7.57,
    "atr": 0.00025473,
    "backers": [
      "Multicoin",
      "Binance Labs"
    ],
    "nextUnlock": "۲.۰٪ در ۹۰ روز آینده",
    "scores": {
      "fundamental": 44,
      "technical": 92,
      "derivatives": 55,
      "news": 74,
      "sentiment": 58
    },
    "histAccuracy": 61
  },
  {
    "rank": 78,
    "symbol": "ZIL",
    "name": "زیلیکا",
    "price": 97.7237,
    "change24h": -7.81,
    "atr": 3.0294347,
    "backers": [
      "Jump Crypto",
      "Framework"
    ],
    "nextUnlock": "آزادسازی خطی ماهانه",
    "scores": {
      "fundamental": 50,
      "technical": 35,
      "derivatives": 63,
      "news": 40,
      "sentiment": 62
    },
    "histAccuracy": 61
  },
  {
    "rank": 79,
    "symbol": "IOTA",
    "name": "آیوتا",
    "price": 0.00630957,
    "change24h": -8.0,
    "atr": 7.571e-05,
    "backers": [
      "a16z",
      "Framework"
    ],
    "nextUnlock": "بدون آنلاک قفل‌شده در ۹۰ روز آینده",
    "scores": {
      "fundamental": 54,
      "technical": 59,
      "derivatives": 73,
      "news": 49,
      "sentiment": 87
    },
    "histAccuracy": 58
  },
  {
    "rank": 80,
    "symbol": "QTUM",
    "name": "کوانتوم",
    "price": 281.84,
    "change24h": 5.15,
    "atr": 13.24648,
    "backers": [
      "Coinbase Ventures",
      "Multicoin"
    ],
    "nextUnlock": "بدون آنلاک قفل‌شده در ۹۰ روز آینده",
    "scores": {
      "fundamental": 62,
      "technical": 71,
      "derivatives": 94,
      "news": 50,
      "sentiment": 51
    },
    "histAccuracy": 69
  },
  {
    "rank": 81,
    "symbol": "WAVES",
    "name": "ویوز",
    "price": 0.034674,
    "change24h": 0.74,
    "atr": 0.001595,
    "backers": [
      "Pantera",
      "Framework"
    ],
    "nextUnlock": "آزادسازی خطی ماهانه",
    "scores": {
      "fundamental": 39,
      "technical": 53,
      "derivatives": 62,
      "news": 86,
      "sentiment": 60
    },
    "histAccuracy": 76
  },
  {
    "rank": 82,
    "symbol": "CELO",
    "name": "سلو",
    "price": 0.00831764,
    "change24h": -5.88,
    "atr": 0.00019962,
    "backers": [
      "Polychain",
      "Framework"
    ],
    "nextUnlock": "۱.۱٪ در ۶۰ روز آینده",
    "scores": {
      "fundamental": 56,
      "technical": 68,
      "derivatives": 91,
      "news": 69,
      "sentiment": 64
    },
    "histAccuracy": 70
  },
  {
    "rank": 83,
    "symbol": "KSM",
    "name": "کوساما",
    "price": 4073.8,
    "change24h": 6.81,
    "atr": 52.9594,
    "backers": [
      "Paradigm",
      "Pantera"
    ],
    "nextUnlock": "۰.۴٪ در ۳۰ روز آینده",
    "scores": {
      "fundamental": 47,
      "technical": 48,
      "derivatives": 49,
      "news": 71,
      "sentiment": 31
    },
    "histAccuracy": 67
  },
  {
    "rank": 84,
    "symbol": "GLMR",
    "name": "مون‌بیم",
    "price": 0.038019,
    "change24h": 2.28,
    "atr": 0.00152076,
    "backers": [
      "Dragonfly",
      "Paradigm"
    ],
    "nextUnlock": "۲.۰٪ در ۹۰ روز آینده",
    "scores": {
      "fundamental": 40,
      "technical": 68,
      "derivatives": 47,
      "news": 56,
      "sentiment": 68
    },
    "histAccuracy": 70
  },
  {
    "rank": 85,
    "symbol": "MOVR",
    "name": "مون‌ریور",
    "price": 16.2181,
    "change24h": -1.09,
    "atr": 0.3730163,
    "backers": [
      "Paradigm",
      "Multicoin"
    ],
    "nextUnlock": "۰.۴٪ در ۳۰ روز آینده",
    "scores": {
      "fundamental": 72,
      "technical": 61,
      "derivatives": 38,
      "news": 43,
      "sentiment": 60
    },
    "histAccuracy": 69
  },
  {
    "rank": 86,
    "symbol": "ANKR",
    "name": "انکر",
    "price": 15848.93,
    "change24h": 2.4,
    "atr": 190.18716,
    "backers": [
      "a16z",
      "Framework"
    ],
    "nextUnlock": "بدون آنلاک قفل‌شده در ۹۰ روز آینده",
    "scores": {
      "fundamental": 83,
      "technical": 30,
      "derivatives": 48,
      "news": 52,
      "sentiment": 64
    },
    "histAccuracy": 82
  },
  {
    "rank": 87,
    "symbol": "SKL",
    "name": "اسکیل",
    "price": 8.3176,
    "change24h": 0.62,
    "atr": 0.2827984,
    "backers": [
      "Polychain",
      "Paradigm"
    ],
    "nextUnlock": "۱.۱٪ در ۶۰ روز آینده",
    "scores": {
      "fundamental": 79,
      "technical": 34,
      "derivatives": 80,
      "news": 46,
      "sentiment": 56
    },
    "histAccuracy": 72
  },
  {
    "rank": 88,
    "symbol": "STORJ",
    "name": "استورج",
    "price": 575.44,
    "change24h": 6.46,
    "atr": 10.35792,
    "backers": [
      "Binance Labs",
      "a16z"
    ],
    "nextUnlock": "۰.۴٪ در ۳۰ روز آینده",
    "scores": {
      "fundamental": 29,
      "technical": 48,
      "derivatives": 42,
      "news": 68,
      "sentiment": 59
    },
    "histAccuracy": 80
  },
  {
    "rank": 89,
    "symbol": "ENS",
    "name": "اتریوم نیم سرویس",
    "price": 602.56,
    "change24h": 3.48,
    "atr": 24.1024,
    "backers": [
      "Dragonfly",
      "Paradigm"
    ],
    "nextUnlock": "۲.۰٪ در ۹۰ روز آینده",
    "scores": {
      "fundamental": 84,
      "technical": 76,
      "derivatives": 76,
      "news": 31,
      "sentiment": 76
    },
    "histAccuracy": 86
  },
  {
    "rank": 90,
    "symbol": "LRC",
    "name": "لوپرینگ",
    "price": 0.831764,
    "change24h": -6.38,
    "atr": 0.0116447,
    "backers": [
      "Polychain",
      "Paradigm"
    ],
    "nextUnlock": "۱.۱٪ در ۶۰ روز آینده",
    "scores": {
      "fundamental": 31,
      "technical": 72,
      "derivatives": 33,
      "news": 60,
      "sentiment": 61
    },
    "histAccuracy": 68
  },
  {
    "rank": 91,
    "symbol": "BAT",
    "name": "بت",
    "price": 407.38,
    "change24h": -0.19,
    "atr": 13.44354,
    "backers": [
      "Paradigm",
      "Framework"
    ],
    "nextUnlock": "۰.۴٪ در ۳۰ روز آینده",
    "scores": {
      "fundamental": 28,
      "technical": 36,
      "derivatives": 74,
      "news": 61,
      "sentiment": 89
    },
    "histAccuracy": 79
  },
  {
    "rank": 92,
    "symbol": "ZRX",
    "name": "زیرو اکس",
    "price": 2511.89,
    "change24h": -1.4,
    "atr": 80.38048,
    "backers": [
      "a16z",
      "Framework"
    ],
    "nextUnlock": "بدون آنلاک قفل‌شده در ۹۰ روز آینده",
    "scores": {
      "fundamental": 43,
      "technical": 86,
      "derivatives": 85,
      "news": 30,
      "sentiment": 69
    },
    "histAccuracy": 62
  },
  {
    "rank": 93,
    "symbol": "SUSHI",
    "name": "سوشی",
    "price": 4.3652,
    "change24h": -4.66,
    "atr": 0.1134952,
    "backers": [
      "Pantera",
      "a16z"
    ],
    "nextUnlock": "آزادسازی خطی ماهانه",
    "scores": {
      "fundamental": 62,
      "technical": 32,
      "derivatives": 90,
      "news": 80,
      "sentiment": 60
    },
    "histAccuracy": 64
  },
  {
    "rank": 94,
    "symbol": "YFI",
    "name": "یرن فایننس",
    "price": 0.00954993,
    "change24h": 0.18,
    "atr": 0.0002865,
    "backers": [
      "Dragonfly",
      "Paradigm"
    ],
    "nextUnlock": "۲.۰٪ در ۹۰ روز آینده",
    "scores": {
      "fundamental": 91,
      "technical": 52,
      "derivatives": 38,
      "news": 74,
      "sentiment": 66
    },
    "histAccuracy": 84
  },
  {
    "rank": 95,
    "symbol": "BAL",
    "name": "بالانسر",
    "price": 0.107152,
    "change24h": 5.23,
    "atr": 0.00160728,
    "backers": [
      "Multicoin",
      "Jump Crypto"
    ],
    "nextUnlock": "۲.۰٪ در ۹۰ روز آینده",
    "scores": {
      "fundamental": 39,
      "technical": 58,
      "derivatives": 62,
      "news": 38,
      "sentiment": 39
    },
    "histAccuracy": 61
  },
  {
    "rank": 96,
    "symbol": "1INCH",
    "name": "وان‌اینچ",
    "price": 3981.07,
    "change24h": -4.7,
    "atr": 87.58354,
    "backers": [
      "a16z",
      "Pantera"
    ],
    "nextUnlock": "بدون آنلاک قفل‌شده در ۹۰ روز آینده",
    "scores": {
      "fundamental": 33,
      "technical": 55,
      "derivatives": 68,
      "news": 43,
      "sentiment": 81
    },
    "histAccuracy": 76
  },
  {
    "rank": 97,
    "symbol": "CAKE",
    "name": "پنکیک‌سواپ",
    "price": 14.7911,
    "change24h": -2.63,
    "atr": 0.4289419,
    "backers": [
      "Framework",
      "Jump Crypto"
    ],
    "nextUnlock": "۱.۱٪ در ۶۰ روز آینده",
    "scores": {
      "fundamental": 49,
      "technical": 45,
      "derivatives": 63,
      "news": 79,
      "sentiment": 79
    },
    "histAccuracy": 67
  },
  {
    "rank": 98,
    "symbol": "RSR",
    "name": "رزرو رایتس",
    "price": 1412.54,
    "change24h": 6.35,
    "atr": 66.38938,
    "backers": [
      "Coinbase Ventures",
      "Multicoin"
    ],
    "nextUnlock": "بدون آنلاک قفل‌شده در ۹۰ روز آینده",
    "scores": {
      "fundamental": 79,
      "technical": 49,
      "derivatives": 71,
      "news": 73,
      "sentiment": 43
    },
    "histAccuracy": 61
  },
  {
    "rank": 99,
    "symbol": "SXP",
    "name": "سولار",
    "price": 0.245471,
    "change24h": -5.41,
    "atr": 0.0076096,
    "backers": [
      "Jump Crypto",
      "Dragonfly"
    ],
    "nextUnlock": "آزادسازی خطی ماهانه",
    "scores": {
      "fundamental": 34,
      "technical": 79,
      "derivatives": 72,
      "news": 41,
      "sentiment": 58
    },
    "histAccuracy": 77
  },
  {
    "rank": 100,
    "symbol": "CTSI",
    "name": "کارتزی",
    "price": 630.96,
    "change24h": 0.0,
    "atr": 7.57152,
    "backers": [
      "a16z",
      "Coinbase Ventures"
    ],
    "nextUnlock": "بدون آنلاک قفل‌شده در ۹۰ روز آینده",
    "scores": {
      "fundamental": 52,
      "technical": 34,
      "derivatives": 78,
      "news": 57,
      "sentiment": 74
    },
    "histAccuracy": 58
  },
  {
    "rank": 101,
    "symbol": "BAND",
    "name": "بند پروتکل",
    "price": 0.019498,
    "change24h": 3.99,
    "atr": 0.0009944,
    "backers": [
      "Jump Crypto",
      "Polychain"
    ],
    "nextUnlock": "آزادسازی خطی ماهانه",
    "scores": {
      "fundamental": 91,
      "technical": 73,
      "derivatives": 56,
      "news": 63,
      "sentiment": 35
    },
    "histAccuracy": 89
  },
  {
    "rank": 102,
    "symbol": "TRB",
    "name": "تلور",
    "price": 104.71,
    "change24h": -4.28,
    "atr": 2.51304,
    "backers": [
      "Polychain",
      "Multicoin"
    ],
    "nextUnlock": "۱.۱٪ در ۶۰ روز آینده",
    "scores": {
      "fundamental": 67,
      "technical": 33,
      "derivatives": 37,
      "news": 36,
      "sentiment": 57
    },
    "histAccuracy": 78
  },
  {
    "rank": 103,
    "symbol": "API3",
    "name": "ای‌پی‌آی۳",
    "price": 0.043652,
    "change24h": -2.66,
    "atr": 0.00113495,
    "backers": [
      "Pantera",
      "Polychain"
    ],
    "nextUnlock": "آزادسازی خطی ماهانه",
    "scores": {
      "fundamental": 63,
      "technical": 93,
      "derivatives": 64,
      "news": 90,
      "sentiment": 65
    },
    "histAccuracy": 72
  },
  {
    "rank": 104,
    "symbol": "UMA",
    "name": "اوما",
    "price": 0.051286,
    "change24h": 1.91,
    "atr": 0.0022053,
    "backers": [
      "Paradigm",
      "Framework"
    ],
    "nextUnlock": "۰.۴٪ در ۳۰ روز آینده",
    "scores": {
      "fundamental": 41,
      "technical": 50,
      "derivatives": 45,
      "news": 69,
      "sentiment": 75
    },
    "histAccuracy": 65
  },
  {
    "rank": 105,
    "symbol": "BNT",
    "name": "بنکور",
    "price": 0.010471,
    "change24h": 3.22,
    "atr": 0.00014659,
    "backers": [
      "Polychain",
      "Binance Labs"
    ],
    "nextUnlock": "۱.۱٪ در ۶۰ روز آینده",
    "scores": {
      "fundamental": 76,
      "technical": 29,
      "derivatives": 63,
      "news": 40,
      "sentiment": 32
    },
    "histAccuracy": 84
  },
  {
    "rank": 106,
    "symbol": "NMR",
    "name": "نومریر",
    "price": 0.015136,
    "change24h": 4.88,
    "atr": 0.00030272,
    "backers": [
      "Dragonfly",
      "Paradigm"
    ],
    "nextUnlock": "۲.۰٪ در ۹۰ روز آینده",
    "scores": {
      "fundamental": 41,
      "technical": 47,
      "derivatives": 37,
      "news": 80,
      "sentiment": 73
    },
    "histAccuracy": 66
  },
  {
    "rank": 107,
    "symbol": "OGN",
    "name": "اوریجین",
    "price": 14.4544,
    "change24h": -6.14,
    "atr": 0.5492672,
    "backers": [
      "Binance Labs",
      "Polychain"
    ],
    "nextUnlock": "۰.۴٪ در ۳۰ روز آینده",
    "scores": {
      "fundamental": 36,
      "technical": 84,
      "derivatives": 59,
      "news": 73,
      "sentiment": 84
    },
    "histAccuracy": 84
  },
  {
    "rank": 108,
    "symbol": "PERP",
    "name": "پرپچوال",
    "price": 22.3872,
    "change24h": -7.45,
    "atr": 0.6044544,
    "backers": [
      "Coinbase Ventures",
      "Multicoin"
    ],
    "nextUnlock": "بدون آنلاک قفل‌شده در ۹۰ روز آینده",
    "scores": {
      "fundamental": 59,
      "technical": 40,
      "derivatives": 90,
      "news": 92,
      "sentiment": 84
    },
    "histAccuracy": 81
  },
  {
    "rank": 109,
    "symbol": "RLC",
    "name": "آی‌اکس‌ال",
    "price": 0.081283,
    "change24h": -2.89,
    "atr": 0.00349517,
    "backers": [
      "Paradigm",
      "Dragonfly"
    ],
    "nextUnlock": "۰.۴٪ در ۳۰ روز آینده",
    "scores": {
      "fundamental": 62,
      "technical": 50,
      "derivatives": 92,
      "news": 60,
      "sentiment": 34
    },
    "histAccuracy": 73
  },
  {
    "rank": 110,
    "symbol": "NKN",
    "name": "ان‌کی‌ان",
    "price": 0.977237,
    "change24h": 5.69,
    "atr": 0.02052198,
    "backers": [
      "Jump Crypto",
      "Dragonfly"
    ],
    "nextUnlock": "آزادسازی خطی ماهانه",
    "scores": {
      "fundamental": 33,
      "technical": 88,
      "derivatives": 32,
      "news": 57,
      "sentiment": 44
    },
    "histAccuracy": 59
  },
  {
    "rank": 111,
    "symbol": "CKB",
    "name": "نرووس",
    "price": 0.128825,
    "change24h": 2.81,
    "atr": 0.00167473,
    "backers": [
      "Paradigm",
      "Pantera"
    ],
    "nextUnlock": "۰.۴٪ در ۳۰ روز آینده",
    "scores": {
      "fundamental": 80,
      "technical": 89,
      "derivatives": 91,
      "news": 60,
      "sentiment": 86
    },
    "histAccuracy": 83
  },
  {
    "rank": 112,
    "symbol": "IOTX",
    "name": "آیوتکس",
    "price": 316.23,
    "change24h": -4.8,
    "atr": 3.79476,
    "backers": [
      "a16z",
      "Polychain"
    ],
    "nextUnlock": "بدون آنلاک قفل‌شده در ۹۰ روز آینده",
    "scores": {
      "fundamental": 80,
      "technical": 82,
      "derivatives": 46,
      "news": 37,
      "sentiment": 60
    },
    "histAccuracy": 58
  },
  {
    "rank": 113,
    "symbol": "SC",
    "name": "سیا",
    "price": 0.158489,
    "change24h": -3.1,
    "atr": 0.00348676,
    "backers": [
      "a16z",
      "Pantera"
    ],
    "nextUnlock": "بدون آنلاک قفل‌شده در ۹۰ روز آینده",
    "scores": {
      "fundamental": 50,
      "technical": 71,
      "derivatives": 57,
      "news": 55,
      "sentiment": 34
    },
    "histAccuracy": 60
  },
  {
    "rank": 114,
    "symbol": "DGB",
    "name": "دیجی‌بایت",
    "price": 0.023988,
    "change24h": 8.08,
    "atr": 0.00047976,
    "backers": [
      "Dragonfly",
      "Binance Labs"
    ],
    "nextUnlock": "۲.۰٪ در ۹۰ روز آینده",
    "scores": {
      "fundamental": 72,
      "technical": 37,
      "derivatives": 61,
      "news": 66,
      "sentiment": 79
    },
    "histAccuracy": 74
  },
  {
    "rank": 115,
    "symbol": "RVN",
    "name": "ریون",
    "price": 1.4791,
    "change24h": 9.37,
    "atr": 0.0428939,
    "backers": [
      "Framework",
      "Multicoin"
    ],
    "nextUnlock": "۱.۱٪ در ۶۰ روز آینده",
    "scores": {
      "fundamental": 68,
      "technical": 37,
      "derivatives": 59,
      "news": 49,
      "sentiment": 55
    },
    "histAccuracy": 67
  },
  {
    "rank": 116,
    "symbol": "CFX",
    "name": "کانفلاکس",
    "price": 0.010471,
    "change24h": 4.22,
    "atr": 0.00035601,
    "backers": [
      "Polychain",
      "Paradigm"
    ],
    "nextUnlock": "۱.۱٪ در ۶۰ روز آینده",
    "scores": {
      "fundamental": 28,
      "technical": 59,
      "derivatives": 40,
      "news": 93,
      "sentiment": 68
    },
    "histAccuracy": 72
  },
  {
    "rank": 117,
    "symbol": "KDA",
    "name": "کادنا",
    "price": 0.524807,
    "change24h": -5.08,
    "atr": 0.01259537,
    "backers": [
      "Polychain",
      "Framework"
    ],
    "nextUnlock": "۱.۱٪ در ۶۰ روز آینده",
    "scores": {
      "fundamental": 91,
      "technical": 94,
      "derivatives": 51,
      "news": 86,
      "sentiment": 51
    },
    "histAccuracy": 78
  },
  {
    "rank": 118,
    "symbol": "FLUX",
    "name": "فلاکس",
    "price": 2754.23,
    "change24h": 4.14,
    "atr": 71.60998,
    "backers": [
      "Pantera",
      "a16z"
    ],
    "nextUnlock": "آزادسازی خطی ماهانه",
    "scores": {
      "fundamental": 30,
      "technical": 51,
      "derivatives": 80,
      "news": 28,
      "sentiment": 45
    },
    "histAccuracy": 72
  },
  {
    "rank": 119,
    "symbol": "WOO",
    "name": "وو نتورک",
    "price": 2.1878,
    "change24h": -1.96,
    "atr": 0.0350048,
    "backers": [
      "Pantera",
      "Multicoin"
    ],
    "nextUnlock": "آزادسازی خطی ماهانه",
    "scores": {
      "fundamental": 61,
      "technical": 50,
      "derivatives": 74,
      "news": 42,
      "sentiment": 38
    },
    "histAccuracy": 70
  },
  {
    "rank": 120,
    "symbol": "GMT",
    "name": "استپن",
    "price": 2.7542,
    "change24h": -4.86,
    "atr": 0.1266932,
    "backers": [
      "Pantera",
      "Polychain"
    ],
    "nextUnlock": "آزادسازی خطی ماهانه",
    "scores": {
      "fundamental": 83,
      "technical": 63,
      "derivatives": 28,
      "news": 72,
      "sentiment": 41
    },
    "histAccuracy": 76
  },
  {
    "rank": 121,
    "symbol": "MAGIC",
    "name": "مجیک",
    "price": 41.6869,
    "change24h": -2.18,
    "atr": 1.4173546,
    "backers": [
      "Polychain",
      "Dragonfly"
    ],
    "nextUnlock": "۱.۱٪ در ۶۰ روز آینده",
    "scores": {
      "fundamental": 41,
      "technical": 49,
      "derivatives": 91,
      "news": 78,
      "sentiment": 56
    },
    "histAccuracy": 88
  },
  {
    "rank": 122,
    "symbol": "HIGH",
    "name": "های‌استریت",
    "price": 1862.09,
    "change24h": 4.97,
    "atr": 54.00061,
    "backers": [
      "Framework",
      "Multicoin"
    ],
    "nextUnlock": "۱.۱٪ در ۶۰ روز آینده",
    "scores": {
      "fundamental": 91,
      "technical": 62,
      "derivatives": 32,
      "news": 47,
      "sentiment": 88
    },
    "histAccuracy": 59
  },
  {
    "rank": 123,
    "symbol": "HOOK",
    "name": "هوکد",
    "price": 446.68,
    "change24h": -2.15,
    "atr": 16.52716,
    "backers": [
      "Coinbase Ventures",
      "Dragonfly"
    ],
    "nextUnlock": "بدون آنلاک قفل‌شده در ۹۰ روز آینده",
    "scores": {
      "fundamental": 66,
      "technical": 28,
      "derivatives": 39,
      "news": 79,
      "sentiment": 75
    },
    "histAccuracy": 59
  },
  {
    "rank": 124,
    "symbol": "ID",
    "name": "اسپیس آی‌دی",
    "price": 1000.0,
    "change24h": 7.7,
    "atr": 22.0,
    "backers": [
      "a16z",
      "Dragonfly"
    ],
    "nextUnlock": "بدون آنلاک قفل‌شده در ۹۰ روز آینده",
    "scores": {
      "fundamental": 38,
      "technical": 64,
      "derivatives": 33,
      "news": 35,
      "sentiment": 49
    },
    "histAccuracy": 84
  },
  {
    "rank": 125,
    "symbol": "ARKM",
    "name": "آرکم",
    "price": 537.03,
    "change24h": -4.07,
    "atr": 24.16635,
    "backers": [
      "Multicoin",
      "Binance Labs"
    ],
    "nextUnlock": "۲.۰٪ در ۹۰ روز آینده",
    "scores": {
      "fundamental": 52,
      "technical": 91,
      "derivatives": 80,
      "news": 37,
      "sentiment": 52
    },
    "histAccuracy": 83
  },
  {
    "rank": 126,
    "symbol": "CYBER",
    "name": "سایبر",
    "price": 0.014454,
    "change24h": -6.14,
    "atr": 0.00054925,
    "backers": [
      "Binance Labs",
      "Multicoin"
    ],
    "nextUnlock": "۰.۴٪ در ۳۰ روز آینده",
    "scores": {
      "fundamental": 29,
      "technical": 68,
      "derivatives": 85,
      "news": 29,
      "sentiment": 49
    },
    "histAccuracy": 84
  },
  {
    "rank": 127,
    "symbol": "PENDLE",
    "name": "پندل",
    "price": 407.38,
    "change24h": 4.81,
    "atr": 5.29594,
    "backers": [
      "Paradigm",
      "Pantera"
    ],
    "nextUnlock": "۰.۴٪ در ۳۰ روز آینده",
    "scores": {
      "fundamental": 56,
      "technical": 35,
      "derivatives": 30,
      "news": 79,
      "sentiment": 45
    },
    "histAccuracy": 67
  },
  {
    "rank": 128,
    "symbol": "RDNT",
    "name": "ریدیانت",
    "price": 1288.25,
    "change24h": 6.31,
    "atr": 55.39475,
    "backers": [
      "Paradigm",
      "Dragonfly"
    ],
    "nextUnlock": "۰.۴٪ در ۳۰ روز آینده",
    "scores": {
      "fundamental": 70,
      "technical": 32,
      "derivatives": 82,
      "news": 46,
      "sentiment": 61
    },
    "histAccuracy": 73
  },
  {
    "rank": 129,
    "symbol": "JOE",
    "name": "تریدر جو",
    "price": 6165.95,
    "change24h": -5.51,
    "atr": 129.48495,
    "backers": [
      "Jump Crypto",
      "Polychain"
    ],
    "nextUnlock": "آزادسازی خطی ماهانه",
    "scores": {
      "fundamental": 39,
      "technical": 43,
      "derivatives": 94,
      "news": 86,
      "sentiment": 50
    },
    "histAccuracy": 75
  },
  {
    "rank": 130,
    "symbol": "GMX",
    "name": "جی‌ام‌اکس",
    "price": 7079.46,
    "change24h": 1.05,
    "atr": 261.94002,
    "backers": [
      "Coinbase Ventures",
      "Framework"
    ],
    "nextUnlock": "بدون آنلاک قفل‌شده در ۹۰ روز آینده",
    "scores": {
      "fundamental": 75,
      "technical": 65,
      "derivatives": 85,
      "news": 51,
      "sentiment": 34
    },
    "histAccuracy": 83
  },
  {
    "rank": 131,
    "symbol": "GNS",
    "name": "گینز نتورک",
    "price": 10471.29,
    "change24h": -0.78,
    "atr": 146.59806,
    "backers": [
      "Polychain",
      "Paradigm"
    ],
    "nextUnlock": "۱.۱٪ در ۶۰ روز آینده",
    "scores": {
      "fundamental": 49,
      "technical": 76,
      "derivatives": 73,
      "news": 92,
      "sentiment": 28
    },
    "histAccuracy": 76
  },
  {
    "rank": 132,
    "symbol": "LQTY",
    "name": "لیکوئیتی",
    "price": 363.08,
    "change24h": 5.26,
    "atr": 6.53544,
    "backers": [
      "Binance Labs",
      "Multicoin"
    ],
    "nextUnlock": "۰.۴٪ در ۳۰ روز آینده",
    "scores": {
      "fundamental": 84,
      "technical": 79,
      "derivatives": 71,
      "news": 86,
      "sentiment": 68
    },
    "histAccuracy": 88
  },
  {
    "rank": 133,
    "symbol": "RPL",
    "name": "راکت پول",
    "price": 13.4896,
    "change24h": 0.83,
    "atr": 0.202344,
    "backers": [
      "Multicoin",
      "Paradigm"
    ],
    "nextUnlock": "۲.۰٪ در ۹۰ روز آینده",
    "scores": {
      "fundamental": 61,
      "technical": 89,
      "derivatives": 92,
      "news": 88,
      "sentiment": 61
    },
    "histAccuracy": 61
  },
  {
    "rank": 134,
    "symbol": "SSV",
    "name": "اس‌اس‌وی",
    "price": 7.7625,
    "change24h": 1.09,
    "atr": 0.3182625,
    "backers": [
      "Jump Crypto",
      "Pantera"
    ],
    "nextUnlock": "آزادسازی خطی ماهانه",
    "scores": {
      "fundamental": 87,
      "technical": 92,
      "derivatives": 45,
      "news": 73,
      "sentiment": 69
    },
    "histAccuracy": 71
  },
  {
    "rank": 135,
    "symbol": "FXS",
    "name": "فرکس شیر",
    "price": 91.2011,
    "change24h": 8.66,
    "atr": 3.4656418,
    "backers": [
      "Binance Labs",
      "Coinbase Ventures"
    ],
    "nextUnlock": "۰.۴٪ در ۳۰ روز آینده",
    "scores": {
      "fundamental": 48,
      "technical": 71,
      "derivatives": 57,
      "news": 92,
      "sentiment": 80
    },
    "histAccuracy": 76
  },
  {
    "rank": 136,
    "symbol": "CVX",
    "name": "کانوکس",
    "price": 0.010715,
    "change24h": 6.23,
    "atr": 0.00037503,
    "backers": [
      "Multicoin",
      "a16z"
    ],
    "nextUnlock": "۲.۰٪ در ۹۰ روز آینده",
    "scores": {
      "fundamental": 46,
      "technical": 84,
      "derivatives": 80,
      "news": 36,
      "sentiment": 59
    },
    "histAccuracy": 89
  },
  {
    "rank": 137,
    "symbol": "AURA",
    "name": "آئورا",
    "price": 0.134896,
    "change24h": -2.17,
    "atr": 0.00472136,
    "backers": [
      "Multicoin",
      "Jump Crypto"
    ],
    "nextUnlock": "۲.۰٪ در ۹۰ روز آینده",
    "scores": {
      "fundamental": 79,
      "technical": 94,
      "derivatives": 92,
      "news": 60,
      "sentiment": 36
    },
    "histAccuracy": 73
  },
  {
    "rank": 138,
    "symbol": "SPELL",
    "name": "اسپل",
    "price": 0.11749,
    "change24h": -3.23,
    "atr": 0.00575701,
    "backers": [
      "Framework",
      "Polychain"
    ],
    "nextUnlock": "۱.۱٪ در ۶۰ روز آینده",
    "scores": {
      "fundamental": 68,
      "technical": 46,
      "derivatives": 57,
      "news": 67,
      "sentiment": 49
    },
    "histAccuracy": 87
  },
  {
    "rank": 139,
    "symbol": "ALCX",
    "name": "آلکمیکس",
    "price": 2.3988,
    "change24h": -1.92,
    "atr": 0.047976,
    "backers": [
      "Dragonfly",
      "Paradigm"
    ],
    "nextUnlock": "۲.۰٪ در ۹۰ روز آینده",
    "scores": {
      "fundamental": 55,
      "technical": 50,
      "derivatives": 65,
      "news": 68,
      "sentiment": 92
    },
    "histAccuracy": 58
  },
  {
    "rank": 140,
    "symbol": "MASK",
    "name": "مسک نتورک",
    "price": 3630.78,
    "change24h": -5.24,
    "atr": 174.27744,
    "backers": [
      "Binance Labs",
      "Dragonfly"
    ],
    "nextUnlock": "۰.۴٪ در ۳۰ روز آینده",
    "scores": {
      "fundamental": 82,
      "technical": 78,
      "derivatives": 48,
      "news": 36,
      "sentiment": 85
    },
    "histAccuracy": 62
  },
  {
    "rank": 141,
    "symbol": "LPT",
    "name": "لایوپیر",
    "price": 0.089125,
    "change24h": -5.85,
    "atr": 0.00240637,
    "backers": [
      "Coinbase Ventures",
      "a16z"
    ],
    "nextUnlock": "بدون آنلاک قفل‌شده در ۹۰ روز آینده",
    "scores": {
      "fundamental": 80,
      "technical": 33,
      "derivatives": 62,
      "news": 80,
      "sentiment": 79
    },
    "histAccuracy": 73
  },
  {
    "rank": 142,
    "symbol": "AUDIO",
    "name": "آدیوس",
    "price": 0.204174,
    "change24h": 9.01,
    "atr": 0.00673774,
    "backers": [
      "Paradigm",
      "Pantera"
    ],
    "nextUnlock": "۰.۴٪ در ۳۰ روز آینده",
    "scores": {
      "fundamental": 42,
      "technical": 66,
      "derivatives": 81,
      "news": 69,
      "sentiment": 60
    },
    "histAccuracy": 63
  },
  {
    "rank": 143,
    "symbol": "AERO",
    "name": "آئرودروم",
    "price": 263.03,
    "change24h": 3.12,
    "atr": 11.57332,
    "backers": [
      "Polychain",
      "a16z"
    ],
    "nextUnlock": "۱.۱٪ در ۶۰ روز آینده",
    "scores": {
      "fundamental": 37,
      "technical": 73,
      "derivatives": 65,
      "news": 33,
      "sentiment": 85
    },
    "histAccuracy": 82
  },
  {
    "rank": 144,
    "symbol": "VELO",
    "name": "ولودروم",
    "price": 0.30903,
    "change24h": -4.31,
    "atr": 0.00648963,
    "backers": [
      "Jump Crypto",
      "Polychain"
    ],
    "nextUnlock": "آزادسازی خطی ماهانه",
    "scores": {
      "fundamental": 71,
      "technical": 58,
      "derivatives": 70,
      "news": 29,
      "sentiment": 37
    },
    "histAccuracy": 59
  },
  {
    "rank": 145,
    "symbol": "AEVO",
    "name": "آیوو",
    "price": 36.3078,
    "change24h": -3.24,
    "atr": 1.7427744,
    "backers": [
      "Binance Labs",
      "Dragonfly"
    ],
    "nextUnlock": "۰.۴٪ در ۳۰ روز آینده",
    "scores": {
      "fundamental": 82,
      "technical": 64,
      "derivatives": 56,
      "news": 94,
      "sentiment": 94
    },
    "histAccuracy": 86
  },
  {
    "rank": 146,
    "symbol": "ETHFI",
    "name": "اترفای",
    "price": 0.954993,
    "change24h": 1.18,
    "atr": 0.04774965,
    "backers": [
      "Dragonfly",
      "Pantera"
    ],
    "nextUnlock": "۲.۰٪ در ۹۰ روز آینده",
    "scores": {
      "fundamental": 69,
      "technical": 58,
      "derivatives": 47,
      "news": 92,
      "sentiment": 80
    },
    "histAccuracy": 88
  },
  {
    "rank": 147,
    "symbol": "ENA",
    "name": "اتنا",
    "price": 3.3113,
    "change24h": -0.28,
    "atr": 0.0794712,
    "backers": [
      "Polychain",
      "Pantera"
    ],
    "nextUnlock": "۱.۱٪ در ۶۰ روز آینده",
    "scores": {
      "fundamental": 53,
      "technical": 85,
      "derivatives": 54,
      "news": 37,
      "sentiment": 54
    },
    "histAccuracy": 78
  },
  {
    "rank": 148,
    "symbol": "ZRO",
    "name": "لیر زیرو",
    "price": 0.074131,
    "change24h": 3.07,
    "atr": 0.00289111,
    "backers": [
      "Framework",
      "Paradigm"
    ],
    "nextUnlock": "۱.۱٪ در ۶۰ روز آینده",
    "scores": {
      "fundamental": 62,
      "technical": 71,
      "derivatives": 38,
      "news": 35,
      "sentiment": 75
    },
    "histAccuracy": 61
  },
  {
    "rank": 149,
    "symbol": "SAGA",
    "name": "ساگا",
    "price": 0.107152,
    "change24h": -6.77,
    "atr": 0.00160728,
    "backers": [
      "Multicoin",
      "Pantera"
    ],
    "nextUnlock": "۲.۰٪ در ۹۰ روز آینده",
    "scores": {
      "fundamental": 83,
      "technical": 73,
      "derivatives": 33,
      "news": 90,
      "sentiment": 93
    },
    "histAccuracy": 61
  },
  {
    "rank": 150,
    "symbol": "TNSR",
    "name": "تنسور",
    "price": 0.072444,
    "change24h": -2.44,
    "atr": 0.00347731,
    "backers": [
      "Binance Labs",
      "a16z"
    ],
    "nextUnlock": "۰.۴٪ در ۳۰ روز آینده",
    "scores": {
      "fundamental": 59,
      "technical": 90,
      "derivatives": 70,
      "news": 92,
      "sentiment": 30
    },
    "histAccuracy": 70
  },
  {
    "rank": 151,
    "symbol": "OMNI",
    "name": "اومنی",
    "price": 0.977237,
    "change24h": -7.81,
    "atr": 0.03029435,
    "backers": [
      "Jump Crypto",
      "Polychain"
    ],
    "nextUnlock": "آزادسازی خطی ماهانه",
    "scores": {
      "fundamental": 81,
      "technical": 94,
      "derivatives": 77,
      "news": 51,
      "sentiment": 92
    },
    "histAccuracy": 85
  },
  {
    "rank": 152,
    "symbol": "ALT",
    "name": "آلت‌لیر",
    "price": 85.1138,
    "change24h": 9.13,
    "atr": 3.830121,
    "backers": [
      "Multicoin",
      "Binance Labs"
    ],
    "nextUnlock": "۲.۰٪ در ۹۰ روز آینده",
    "scores": {
      "fundamental": 40,
      "technical": 64,
      "derivatives": 80,
      "news": 35,
      "sentiment": 35
    },
    "histAccuracy": 59
  },
  {
    "rank": 153,
    "symbol": "MANTA",
    "name": "مانتا",
    "price": 512.86,
    "change24h": 0.41,
    "atr": 6.66718,
    "backers": [
      "Paradigm",
      "Pantera"
    ],
    "nextUnlock": "۰.۴٪ در ۳۰ روز آینده",
    "scores": {
      "fundamental": 90,
      "technical": 88,
      "derivatives": 83,
      "news": 50,
      "sentiment": 47
    },
    "histAccuracy": 59
  },
  {
    "rank": 154,
    "symbol": "DYM",
    "name": "دایمنشن",
    "price": 43.6516,
    "change24h": -2.66,
    "atr": 1.1349416,
    "backers": [
      "Pantera",
      "Binance Labs"
    ],
    "nextUnlock": "آزادسازی خطی ماهانه",
    "scores": {
      "fundamental": 30,
      "technical": 94,
      "derivatives": 28,
      "news": 71,
      "sentiment": 82
    },
    "histAccuracy": 88
  },
  {
    "rank": 155,
    "symbol": "PIXEL",
    "name": "پیکسل",
    "price": 0.416869,
    "change24h": 4.82,
    "atr": 0.00583617,
    "backers": [
      "Polychain",
      "Framework"
    ],
    "nextUnlock": "۱.۱٪ در ۶۰ روز آینده",
    "scores": {
      "fundamental": 63,
      "technical": 36,
      "derivatives": 69,
      "news": 59,
      "sentiment": 90
    },
    "histAccuracy": 76
  },
  {
    "rank": 156,
    "symbol": "PORTAL",
    "name": "پورتال",
    "price": 138.04,
    "change24h": 5.34,
    "atr": 3.58904,
    "backers": [
      "Pantera",
      "Binance Labs"
    ],
    "nextUnlock": "آزادسازی خطی ماهانه",
    "scores": {
      "fundamental": 94,
      "technical": 85,
      "derivatives": 34,
      "news": 39,
      "sentiment": 70
    },
    "histAccuracy": 80
  },
  {
    "rank": 157,
    "symbol": "AXL",
    "name": "اکسلار",
    "price": 0.038019,
    "change24h": 7.78,
    "atr": 0.00114057,
    "backers": [
      "Dragonfly",
      "Paradigm"
    ],
    "nextUnlock": "۲.۰٪ در ۹۰ روز آینده",
    "scores": {
      "fundamental": 87,
      "technical": 79,
      "derivatives": 69,
      "news": 52,
      "sentiment": 50
    },
    "histAccuracy": 60
  },
  {
    "rank": 158,
    "symbol": "METIS",
    "name": "متیس",
    "price": 13803.84,
    "change24h": 4.84,
    "atr": 220.86144,
    "backers": [
      "Pantera",
      "Binance Labs"
    ],
    "nextUnlock": "آزادسازی خطی ماهانه",
    "scores": {
      "fundamental": 44,
      "technical": 42,
      "derivatives": 93,
      "news": 54,
      "sentiment": 32
    },
    "histAccuracy": 62
  },
  {
    "rank": 159,
    "symbol": "OSMO",
    "name": "اوسموسیس",
    "price": 6760.83,
    "change24h": -6.97,
    "atr": 236.62905,
    "backers": [
      "Multicoin",
      "Pantera"
    ],
    "nextUnlock": "۲.۰٪ در ۹۰ روز آینده",
    "scores": {
      "fundamental": 65,
      "technical": 49,
      "derivatives": 90,
      "news": 39,
      "sentiment": 79
    },
    "histAccuracy": 81
  },
  {
    "rank": 160,
    "symbol": "AKT",
    "name": "آکاش",
    "price": 0.114815,
    "change24h": -2.74,
    "atr": 0.00206667,
    "backers": [
      "Binance Labs",
      "Polychain"
    ],
    "nextUnlock": "۰.۴٪ در ۳۰ روز آینده",
    "scores": {
      "fundamental": 83,
      "technical": 73,
      "derivatives": 41,
      "news": 45,
      "sentiment": 82
    },
    "histAccuracy": 64
  },
  {
    "rank": 161,
    "symbol": "NTRN",
    "name": "نوترون",
    "price": 323.59,
    "change24h": 2.71,
    "atr": 13.91437,
    "backers": [
      "Paradigm",
      "a16z"
    ],
    "nextUnlock": "۰.۴٪ در ۳۰ روز آینده",
    "scores": {
      "fundamental": 74,
      "technical": 59,
      "derivatives": 72,
      "news": 51,
      "sentiment": 68
    },
    "histAccuracy": 89
  },
  {
    "rank": 162,
    "symbol": "W",
    "name": "ورم‌هول",
    "price": 9549.93,
    "change24h": 8.18,
    "atr": 286.4979,
    "backers": [
      "Dragonfly",
      "Pantera"
    ],
    "nextUnlock": "۲.۰٪ در ۹۰ روز آینده",
    "scores": {
      "fundamental": 79,
      "technical": 90,
      "derivatives": 39,
      "news": 40,
      "sentiment": 68
    },
    "histAccuracy": 84
  },
  {
    "rank": 163,
    "symbol": "LISTA",
    "name": "لیستا",
    "price": 0.023442,
    "change24h": -0.43,
    "atr": 0.00114866,
    "backers": [
      "Framework",
      "Dragonfly"
    ],
    "nextUnlock": "۱.۱٪ در ۶۰ روز آینده",
    "scores": {
      "fundamental": 82,
      "technical": 62,
      "derivatives": 78,
      "news": 70,
      "sentiment": 88
    },
    "histAccuracy": 87
  },
  {
    "rank": 164,
    "symbol": "BB",
    "name": "باونس‌بیت",
    "price": 0.831764,
    "change24h": 2.12,
    "atr": 0.01996234,
    "backers": [
      "Polychain",
      "Binance Labs"
    ],
    "nextUnlock": "۱.۱٪ در ۶۰ روز آینده",
    "scores": {
      "fundamental": 76,
      "technical": 60,
      "derivatives": 41,
      "news": 42,
      "sentiment": 82
    },
    "histAccuracy": 62
  },
  {
    "rank": 165,
    "symbol": "IO",
    "name": "آی‌او نت",
    "price": 10964.78,
    "change24h": 0.74,
    "atr": 504.37988,
    "backers": [
      "Pantera",
      "Jump Crypto"
    ],
    "nextUnlock": "آزادسازی خطی ماهانه",
    "scores": {
      "fundamental": 79,
      "technical": 66,
      "derivatives": 74,
      "news": 71,
      "sentiment": 89
    },
    "histAccuracy": 76
  },
  {
    "rank": 166,
    "symbol": "REZ",
    "name": "رنزو",
    "price": 398.11,
    "change24h": -5.7,
    "atr": 16.72062,
    "backers": [
      "a16z",
      "Coinbase Ventures"
    ],
    "nextUnlock": "بدون آنلاک قفل‌شده در ۹۰ روز آینده",
    "scores": {
      "fundamental": 90,
      "technical": 91,
      "derivatives": 42,
      "news": 30,
      "sentiment": 35
    },
    "histAccuracy": 64
  },
  {
    "rank": 167,
    "symbol": "QNT",
    "name": "کوانت",
    "price": 21.3796,
    "change24h": -3.97,
    "atr": 0.320694,
    "backers": [
      "Multicoin",
      "Framework"
    ],
    "nextUnlock": "۲.۰٪ در ۹۰ روز آینده",
    "scores": {
      "fundamental": 51,
      "technical": 74,
      "derivatives": 64,
      "news": 35,
      "sentiment": 93
    },
    "histAccuracy": 77
  },
  {
    "rank": 168,
    "symbol": "GNO",
    "name": "گنوسیس",
    "price": 0.028184,
    "change24h": -0.35,
    "atr": 0.00047913,
    "backers": [
      "Coinbase Ventures",
      "Binance Labs"
    ],
    "nextUnlock": "بدون آنلاک قفل‌شده در ۹۰ روز آینده",
    "scores": {
      "fundamental": 42,
      "technical": 91,
      "derivatives": 47,
      "news": 74,
      "sentiment": 85
    },
    "histAccuracy": 87
  },
  {
    "rank": 169,
    "symbol": "XEC",
    "name": "ای‌کش",
    "price": 3801.89,
    "change24h": 7.28,
    "atr": 76.0378,
    "backers": [
      "Dragonfly",
      "Pantera"
    ],
    "nextUnlock": "۲.۰٪ در ۹۰ روز آینده",
    "scores": {
      "fundamental": 41,
      "technical": 75,
      "derivatives": 88,
      "news": 47,
      "sentiment": 76
    },
    "histAccuracy": 74
  },
  {
    "rank": 170,
    "symbol": "KNC",
    "name": "کایبر",
    "price": 1.2589,
    "change24h": 7.3,
    "atr": 0.0276958,
    "backers": [
      "a16z",
      "Multicoin"
    ],
    "nextUnlock": "بدون آنلاک قفل‌شده در ۹۰ روز آینده",
    "scores": {
      "fundamental": 56,
      "technical": 94,
      "derivatives": 35,
      "news": 94,
      "sentiment": 74
    },
    "histAccuracy": 76
  },
  {
    "rank": 171,
    "symbol": "ONT",
    "name": "آنتولوژی",
    "price": 0.011749,
    "change24h": -2.23,
    "atr": 0.00034072,
    "backers": [
      "Framework",
      "Dragonfly"
    ],
    "nextUnlock": "۱.۱٪ در ۶۰ روز آینده",
    "scores": {
      "fundamental": 51,
      "technical": 68,
      "derivatives": 65,
      "news": 58,
      "sentiment": 76
    },
    "histAccuracy": 67
  },
  {
    "rank": 172,
    "symbol": "ICX",
    "name": "آیکون",
    "price": 107.15,
    "change24h": -0.27,
    "atr": 2.67875,
    "backers": [
      "Multicoin",
      "Binance Labs"
    ],
    "nextUnlock": "۲.۰٪ در ۹۰ روز آینده",
    "scores": {
      "fundamental": 83,
      "technical": 52,
      "derivatives": 46,
      "news": 58,
      "sentiment": 46
    },
    "histAccuracy": 87
  },
  {
    "rank": 173,
    "symbol": "ZEN",
    "name": "هورایزن",
    "price": 4.2658,
    "change24h": -1.17,
    "atr": 0.063987,
    "backers": [
      "Multicoin",
      "Binance Labs"
    ],
    "nextUnlock": "۲.۰٪ در ۹۰ روز آینده",
    "scores": {
      "fundamental": 39,
      "technical": 34,
      "derivatives": 56,
      "news": 71,
      "sentiment": 56
    },
    "histAccuracy": 61
  },
  {
    "rank": 174,
    "symbol": "BTT",
    "name": "بیت‌تورنت",
    "price": 6456.54,
    "change24h": -7.99,
    "atr": 83.93502,
    "backers": [
      "Paradigm",
      "a16z"
    ],
    "nextUnlock": "۰.۴٪ در ۳۰ روز آینده",
    "scores": {
      "fundamental": 63,
      "technical": 42,
      "derivatives": 48,
      "news": 78,
      "sentiment": 80
    },
    "histAccuracy": 59
  },
  {
    "rank": 175,
    "symbol": "JASMY",
    "name": "جس‌مای",
    "price": 0.038019,
    "change24h": 0.28,
    "atr": 0.00152076,
    "backers": [
      "Dragonfly",
      "Pantera"
    ],
    "nextUnlock": "۲.۰٪ در ۹۰ روز آینده",
    "scores": {
      "fundamental": 71,
      "technical": 70,
      "derivatives": 28,
      "news": 65,
      "sentiment": 56
    },
    "histAccuracy": 86
  },
  {
    "rank": 176,
    "symbol": "HOT",
    "name": "هولو",
    "price": 0.676083,
    "change24h": -7.47,
    "atr": 0.01690207,
    "backers": [
      "Multicoin",
      "Paradigm"
    ],
    "nextUnlock": "۲.۰٪ در ۹۰ روز آینده",
    "scores": {
      "fundamental": 71,
      "technical": 85,
      "derivatives": 35,
      "news": 29,
      "sentiment": 35
    },
    "histAccuracy": 71
  },
  {
    "rank": 177,
    "symbol": "WIN",
    "name": "وینک",
    "price": 794.33,
    "change24h": 2.6,
    "atr": 25.41856,
    "backers": [
      "a16z",
      "Coinbase Ventures"
    ],
    "nextUnlock": "بدون آنلاک قفل‌شده در ۹۰ روز آینده",
    "scores": {
      "fundamental": 50,
      "technical": 36,
      "derivatives": 72,
      "news": 28,
      "sentiment": 44
    },
    "histAccuracy": 86
  },
  {
    "rank": 178,
    "symbol": "TFUEL",
    "name": "تتا فیول",
    "price": 426.58,
    "change24h": 1.83,
    "atr": 14.9303,
    "backers": [
      "Multicoin",
      "a16z"
    ],
    "nextUnlock": "۲.۰٪ در ۹۰ روز آینده",
    "scores": {
      "fundamental": 80,
      "technical": 68,
      "derivatives": 71,
      "news": 78,
      "sentiment": 61
    },
    "histAccuracy": 81
  },
  {
    "rank": 179,
    "symbol": "CHR",
    "name": "کرومیا",
    "price": 912.01,
    "change24h": 7.66,
    "atr": 16.41618,
    "backers": [
      "Binance Labs",
      "Coinbase Ventures"
    ],
    "nextUnlock": "۰.۴٪ در ۳۰ روز آینده",
    "scores": {
      "fundamental": 65,
      "technical": 28,
      "derivatives": 36,
      "news": 58,
      "sentiment": 36
    },
    "histAccuracy": 88
  },
  {
    "rank": 180,
    "symbol": "C98",
    "name": "کوین ۹۸",
    "price": 323.59,
    "change24h": -1.29,
    "atr": 13.91437,
    "backers": [
      "Paradigm",
      "Pantera"
    ],
    "nextUnlock": "۰.۴٪ در ۳۰ روز آینده",
    "scores": {
      "fundamental": 40,
      "technical": 28,
      "derivatives": 38,
      "news": 30,
      "sentiment": 60
    },
    "histAccuracy": 73
  },
  {
    "rank": 181,
    "symbol": "ACH",
    "name": "آلکمی پی",
    "price": 1.0715,
    "change24h": -5.27,
    "atr": 0.0482175,
    "backers": [
      "Multicoin",
      "Binance Labs"
    ],
    "nextUnlock": "۲.۰٪ در ۹۰ روز آینده",
    "scores": {
      "fundamental": 73,
      "technical": 88,
      "derivatives": 58,
      "news": 75,
      "sentiment": 39
    },
    "histAccuracy": 59
  },
  {
    "rank": 182,
    "symbol": "BICO",
    "name": "بایکونومی",
    "price": 478.63,
    "change24h": 7.38,
    "atr": 14.3589,
    "backers": [
      "Dragonfly",
      "Binance Labs"
    ],
    "nextUnlock": "۲.۰٪ در ۹۰ روز آینده",
    "scores": {
      "fundamental": 49,
      "technical": 43,
      "derivatives": 66,
      "news": 54,
      "sentiment": 79
    },
    "histAccuracy": 60
  },
  {
    "rank": 183,
    "symbol": "PRIME",
    "name": "ایچلون پرایم",
    "price": 0.141254,
    "change24h": -6.65,
    "atr": 0.00381386,
    "backers": [
      "Coinbase Ventures",
      "Jump Crypto"
    ],
    "nextUnlock": "بدون آنلاک قفل‌شده در ۹۰ روز آینده",
    "scores": {
      "fundamental": 37,
      "technical": 83,
      "derivatives": 68,
      "news": 64,
      "sentiment": 50
    },
    "histAccuracy": 65
  },
  {
    "rank": 184,
    "symbol": "ASTR",
    "name": "آستار",
    "price": 9332.54,
    "change24h": 9.17,
    "atr": 457.29446,
    "backers": [
      "Framework",
      "Polychain"
    ],
    "nextUnlock": "۱.۱٪ در ۶۰ روز آینده",
    "scores": {
      "fundamental": 69,
      "technical": 42,
      "derivatives": 50,
      "news": 64,
      "sentiment": 91
    },
    "histAccuracy": 63
  },
  {
    "rank": 185,
    "symbol": "CFG",
    "name": "سنتریفیوژ",
    "price": 0.038905,
    "change24h": 3.79,
    "atr": 0.00120606,
    "backers": [
      "Jump Crypto",
      "Paradigm"
    ],
    "nextUnlock": "آزادسازی خطی ماهانه",
    "scores": {
      "fundamental": 92,
      "technical": 75,
      "derivatives": 51,
      "news": 67,
      "sentiment": 57
    },
    "histAccuracy": 85
  },
  {
    "rank": 186,
    "symbol": "PAXG",
    "name": "پکس گلد",
    "price": 0.010965,
    "change24h": -6.26,
    "atr": 0.00028509,
    "backers": [
      "Pantera",
      "Binance Labs"
    ],
    "nextUnlock": "آزادسازی خطی ماهانه",
    "scores": {
      "fundamental": 60,
      "technical": 76,
      "derivatives": 83,
      "news": 60,
      "sentiment": 65
    },
    "histAccuracy": 64
  },
  {
    "rank": 187,
    "symbol": "TWT",
    "name": "تراست ولت",
    "price": 0.660693,
    "change24h": -4.48,
    "atr": 0.02907049,
    "backers": [
      "Polychain",
      "Paradigm"
    ],
    "nextUnlock": "۱.۱٪ در ۶۰ روز آینده",
    "scores": {
      "fundamental": 46,
      "technical": 66,
      "derivatives": 92,
      "news": 63,
      "sentiment": 84
    },
    "histAccuracy": 58
  },
  {
    "rank": 188,
    "symbol": "NEXO",
    "name": "نکسو",
    "price": 0.138038,
    "change24h": 8.84,
    "atr": 0.00220861,
    "backers": [
      "Pantera",
      "Polychain"
    ],
    "nextUnlock": "آزادسازی خطی ماهانه",
    "scores": {
      "fundamental": 35,
      "technical": 88,
      "derivatives": 84,
      "news": 68,
      "sentiment": 44
    },
    "histAccuracy": 62
  },
  {
    "rank": 189,
    "symbol": "ILV",
    "name": "ایلوویوم",
    "price": 194.98,
    "change24h": 7.49,
    "atr": 7.99418,
    "backers": [
      "Jump Crypto",
      "Pantera"
    ],
    "nextUnlock": "آزادسازی خطی ماهانه",
    "scores": {
      "fundamental": 91,
      "technical": 31,
      "derivatives": 50,
      "news": 40,
      "sentiment": 48
    },
    "histAccuracy": 79
  },
  {
    "rank": 190,
    "symbol": "YGG",
    "name": "ییلد گیلد",
    "price": 954.99,
    "change24h": -7.32,
    "atr": 38.1996,
    "backers": [
      "Dragonfly",
      "Binance Labs"
    ],
    "nextUnlock": "۲.۰٪ در ۹۰ روز آینده",
    "scores": {
      "fundamental": 42,
      "technical": 93,
      "derivatives": 28,
      "news": 31,
      "sentiment": 70
    },
    "histAccuracy": 86
  },
  {
    "rank": 191,
    "symbol": "SUPER",
    "name": "سوپرورس",
    "price": 11481.54,
    "change24h": 5.26,
    "atr": 206.66772,
    "backers": [
      "Binance Labs",
      "Coinbase Ventures"
    ],
    "nextUnlock": "۰.۴٪ در ۳۰ روز آینده",
    "scores": {
      "fundamental": 65,
      "technical": 65,
      "derivatives": 66,
      "news": 40,
      "sentiment": 36
    },
    "histAccuracy": 88
  },
  {
    "rank": 192,
    "symbol": "RARE",
    "name": "سوپرریر",
    "price": 1.2303,
    "change24h": 9.79,
    "atr": 0.0381393,
    "backers": [
      "Jump Crypto",
      "Polychain"
    ],
    "nextUnlock": "آزادسازی خطی ماهانه",
    "scores": {
      "fundamental": 83,
      "technical": 83,
      "derivatives": 88,
      "news": 62,
      "sentiment": 37
    },
    "histAccuracy": 69
  },
  {
    "rank": 193,
    "symbol": "TRU",
    "name": "ترو فای",
    "price": 35.4813,
    "change24h": 8.75,
    "atr": 1.6676211,
    "backers": [
      "Coinbase Ventures",
      "Dragonfly"
    ],
    "nextUnlock": "بدون آنلاک قفل‌شده در ۹۰ روز آینده",
    "scores": {
      "fundamental": 31,
      "technical": 51,
      "derivatives": 64,
      "news": 52,
      "sentiment": 66
    },
    "histAccuracy": 77
  },
  {
    "rank": 194,
    "symbol": "MLN",
    "name": "آنزیم",
    "price": 5888.44,
    "change24h": -3.53,
    "atr": 111.88036,
    "backers": [
      "Framework",
      "Jump Crypto"
    ],
    "nextUnlock": "۱.۱٪ در ۶۰ روز آینده",
    "scores": {
      "fundamental": 35,
      "technical": 49,
      "derivatives": 56,
      "news": 43,
      "sentiment": 70
    },
    "histAccuracy": 89
  },
  {
    "rank": 195,
    "symbol": "REQ",
    "name": "ریکوئست",
    "price": 1000.0,
    "change24h": -3.3,
    "atr": 42.0,
    "backers": [
      "a16z",
      "Framework"
    ],
    "nextUnlock": "بدون آنلاک قفل‌شده در ۹۰ روز آینده",
    "scores": {
      "fundamental": 66,
      "technical": 54,
      "derivatives": 51,
      "news": 37,
      "sentiment": 92
    },
    "histAccuracy": 72
  },
  {
    "rank": 196,
    "symbol": "DENT",
    "name": "دنت",
    "price": 12882.5,
    "change24h": 7.31,
    "atr": 296.2975,
    "backers": [
      "Paradigm",
      "a16z"
    ],
    "nextUnlock": "۰.۴٪ در ۳۰ روز آینده",
    "scores": {
      "fundamental": 94,
      "technical": 30,
      "derivatives": 35,
      "news": 77,
      "sentiment": 56
    },
    "histAccuracy": 85
  },
  {
    "rank": 197,
    "symbol": "STMX",
    "name": "استورم‌ایکس",
    "price": 0.019953,
    "change24h": -3.5,
    "atr": 0.00043897,
    "backers": [
      "a16z",
      "Polychain"
    ],
    "nextUnlock": "بدون آنلاک قفل‌شده در ۹۰ روز آینده",
    "scores": {
      "fundamental": 45,
      "technical": 74,
      "derivatives": 65,
      "news": 50,
      "sentiment": 50
    },
    "histAccuracy": 76
  },
  {
    "rank": 198,
    "symbol": "XVG",
    "name": "ورج",
    "price": 2.138,
    "change24h": 4.03,
    "atr": 0.03207,
    "backers": [
      "Multicoin",
      "Pantera"
    ],
    "nextUnlock": "۲.۰٪ در ۹۰ روز آینده",
    "scores": {
      "fundamental": 76,
      "technical": 71,
      "derivatives": 41,
      "news": 46,
      "sentiment": 45
    },
    "histAccuracy": 85
  },
  {
    "rank": 199,
    "symbol": "SYS",
    "name": "سیس‌کوین",
    "price": 7244.36,
    "change24h": 6.56,
    "atr": 202.84208,
    "backers": [
      "Binance Labs",
      "a16z"
    ],
    "nextUnlock": "۰.۴٪ در ۳۰ روز آینده",
    "scores": {
      "fundamental": 87,
      "technical": 82,
      "derivatives": 67,
      "news": 74,
      "sentiment": 45
    },
    "histAccuracy": 66
  },
  {
    "rank": 200,
    "symbol": "XVS",
    "name": "ونوس",
    "price": 72.4436,
    "change24h": -3.94,
    "atr": 1.3039848,
    "backers": [
      "Binance Labs",
      "Jump Crypto"
    ],
    "nextUnlock": "۰.۴٪ در ۳۰ روز آینده",
    "scores": {
      "fundamental": 83,
      "technical": 49,
      "derivatives": 51,
      "news": 75,
      "sentiment": 86
    },
    "histAccuracy": 64
  }
];

if (SAMPLE_COINS.length !== 200) {
  throw new Error("SAMPLE_COINS must contain 200 rows");
}
