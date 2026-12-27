# کوانت‌ترید

پلتفرم تحلیل پنج‌لایه و کپی‌ترید غیرحضانتی. هسته ریاضی، تسویه High-Water Mark، کانکتور BingX، ربات تلگرام، و داشبورد Next.js در همین مخزن هستند.

## مجوز

Copyright © 2026 Alireza Taheri

این نرم‌افزار تحت [PolyForm Strict License 1.0.0](LICENSE) منتشر شده است. این محدودترین مجوز استاندارد نرم‌افزار برای جلوگیری از استفاده تجاری است:

- استفاده تجاری ممنوع است. فروش، سرویس پولی، و به‌کارگیری داخل محصول یا کسب‌وکاری که درآمد دارد مجاز نیست.
- تغییر کد و ساخت اثر مشتق مجاز نیست.
- پخش دوباره کد، از جمله کپی کردن آن در مخزن یا محصول دیگر، مجاز نیست.
- استفاده غیرتجاری شخصی، پژوهشی، آموزشی و آزمایشی مجاز است.

هر حقی که این مجوز صریحاً نداده باشد برای دارنده حق تکثیر باقی می‌ماند. متن کامل در فایل `LICENSE` است.

## چه چیزی داخل است

- **Quant Engine** امتیاز فاندامنتال، تکنیکال، مشتقه، اخبار (با افت زمانی نمایی) و سنتیمنت معکوس ترس/طمع را ترکیب می‌کند، جهت LONG / SHORT / NEUTRAL و رنج ورود، حد ضرر و سه هدف را از ATR می‌سازد، سود خالص و قیمت لیکوئید را حساب می‌کند، و بک‌تست استراتژی را برمی‌گرداند.
- **Execution Core** کارمزد را فقط روی سود بالای سقف تاریخی می‌گیرد: ۱۵٪ برای Auto-Bot (همه برای پلتفرم) و ۲۰٪ برای کپی از تریدر مرجع (۱۴٪ تریدر + ۶٪ پلتفرم). اگر موجودی Fuel تمام شود، معامله جدید متوقف می‌شود. حجم دنبال‌کننده نسبی است، ضرر روزانه و لغزش قیمت معامله را می‌بندند، و اهرم از سقف استراتژی بالاتر نمی‌رود. کلید API صرافی با AES-256-GCM رمز می‌شود. کانکتور CCXT برای BingX، Toobit و LBank کلید دارای مجوز برداشت را رد می‌کند، حد ضرر و حد سود را همراه سفارش می‌فرستد، و Panic Close پوزیشن‌های باز را با `reduceOnly` می‌بندد.
- **ربات تلگرام** با `/start LINK_TOKEN` حساب را وصل می‌کند و کارت سیگنال، موجودی Fuel و تأیید توقف اضطراری را می‌فرستد.
- **داشبورد** دویست رمزارز نمونه، ماشین‌حساب اهرم، استودیوی وزن‌ها با بک‌تست آنی، و کارت Fuel / HWM را نشان می‌دهد. قیمت‌ها زنده نیستند.
- **دیتابیس** کاربران، لینک تلگرام، کلید صرافی، ۲۰۰ کوین و فاندامنتال، کندل‌های TimescaleDB، استراتژی و سیگنال، مارکت‌پلیس کپی‌ترید، دفتر معاملات، Fuel Wallet، ردیاب HWM و دفتر کارمزد را پوشش می‌دهد.

## پیش‌نیاز

- Docker و Docker Compose
- Python 3.12
- Node.js 22

## بالا آوردن دیتابیس

```bash
docker compose up -d
```

Postgres (TimescaleDB) روی پورت `5432` و Redis روی `6379` بالا می‌آید. هنگام اولین ساخت volume سه فایل به ترتیب اجرا می‌شوند: `database/schema.sql` (جدول‌ها)، `database/settlement.sql` (تسویه اتمیک HWM و شارژ Fuel)، و `database/timescale.sql` (Hypertable، فشرده‌سازی و کندل‌های 1h/4h/1d).

> **معاملات درون‌روزی (۱۵ دقیقه، ۳۰ دقیقه، ۱ ساعت):** نتیجه بک‌تست کور یک‌ساله با ۱۰ هزار دلار، اندیکاتورها، ساعت بازار آسیا و لایه خبر در [`docs/intraday-holdout-report.md`](docs/intraday-holdout-report.md) است.

## واچ‌لیست، هشدار و خبر زنده

- صفحه `/watchlist` در وب: قیمت زنده، وضعیت RSI، MACD، بولینگر، ایچیموکو و روند SMA هر کوین، نمودار کندل با اندیکاتورها، و ساخت هشدار. واچ‌لیست در حالت زنده در دیتابیس ذخیره می‌شود (`database/watchlist.sql`).
- worker رصد مداوم: هر دقیقه خبر می‌خواند، اندیکاتورها را حساب می‌کند و هشدارها را به تلگرام می‌فرستد:

```bash
cd services/quant-engine
DATABASE_URL=postgresql://quant_user:quant_strong_password@localhost:5432/quant_saas \
TELEGRAM_BOT_TOKEN=... python -m engine.watch_worker
```

متغیرهای اختیاری: `WATCH_INTERVAL_S` (پیش‌فرض ۶۰)، `NEWS_FEEDS` (فهرست RSS)، `CRYPTOPANIC_TOKEN`.

بازبینی فنی RFC و تصمیم‌های معماری در [`docs/rfc-review.md`](docs/rfc-review.md) است.

> **پیش از هر استفاده با پول واقعی [`docs/backtest-report.md`](docs/backtest-report.md) را بخوانید.** بک‌تست Walk-Forward روی داده واقعی Binance نشان داد موتور فعلی روی داده دست‌نخورده ۲۰۲۵–۲۰۲۶ پیش‌بینی بهتر از شانس ندارد (۵۱٫۵٪) و «دقت واقعی» قبلی ۱۳ تا ۳۹ واحد بالاتر از برد واقعی بود؛ اکنون نرخ برد اندازه‌گیری‌شده نمایش داده می‌شود. تنها استراتژی که هر سال ۲۰۲۱ تا ۲۰۲۶ مثبت بود «ربات روند BTC/ETH» است.

```text
user: quant_user
password: quant_strong_password
database: quant_saas
```

اگر volume از قبل ساخته شده و اسکیما را عوض کرده‌اید، volume را پاک کنید و دوباره بالا بیاورید:

```bash
docker compose down -v
docker compose up -d
```

## تست‌ها

هر دو مجموعه را یک‌جا:

```bash
make test
```

یا جداگانه:

```bash
cd services/quant-engine
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
pytest -v
```

```bash
cd services/execution-engine
npm install
npm test
```

Quant Engine باید ۲۱ تست (هسته، API با کلید، و تست نبود نگاه به آینده در فاکتورها) و Execution Core باید ۲۶ تست (تسویه، ریسک، رمزنگاری، کانکتور صرافی، همگام‌سازی دفتر و Worker صف‌ها) را سبز کند.

تست تسویه اتمیک روی Postgres (توابع `settle_trade` و `credit_fuel`):

```bash
docker compose up -d
make test-db
```

## اجرای API

```bash
cd services/quant-engine
source .venv/bin/activate
uvicorn engine.api:app --host 0.0.0.0 --port 8091
```

مسیرها:

- `GET /health`
- `POST /api/v1/analyze` — سیگنال پنج‌فاکتوره
- `POST /api/v1/calculator/pnl` — سود خالص، R/R و قیمت لیکوئید
- `POST /api/v1/backtest` — بک‌تست روی سری قیمت و امتیاز
- `GET /docs` — OpenAPI

نمونه تحلیل:

```bash
curl -s http://127.0.0.1:8091/api/v1/analyze \
  -H 'content-type: application/json' \
  -d '{
    "symbol": "BTC",
    "current_price": 90000,
    "atr": 1200,
    "fundamental_score": 85,
    "technical_score": 82,
    "derivatives_score": 80,
    "news_items": [{"sentiment": 0.8, "impact": 0.9, "hours_ago": 1}],
    "fear_greed_index": 20,
    "historical_accuracy_pct": 78,
    "horizon": "SHORT_TERM"
  }'
```

وزن پیش‌فرض کوتاه‌مدت `0.10 / 0.35 / 0.30 / 0.15 / 0.10` و بلندمدت `0.40 / 0.25 / 0.10 / 0.15 / 0.10` است (فاندامنتال، تکنیکال، مشتقه، اخبار، سنتیمنت). امتیاز ۶۰ به بالا LONG، ۴۰ به پایین SHORT، و بین آن‌ها NEUTRAL است.

## ربات تلگرام

توکن را از BotFather بگیرید. بدون `TELEGRAM_BOT_TOKEN` پروسه شروع نمی‌شود.

```bash
cd services/telegram-bot
npm install
TELEGRAM_BOT_TOKEN="YOUR_TOKEN" QUANT_API_URL="http://127.0.0.1:8000" npm run dev
```

برای این حالت، API را روی پورت ۸۰۰۰ بالا بیاورید:

```bash
cd services/quant-engine
source .venv/bin/activate
uvicorn engine.api:app --host 0.0.0.0 --port 8000
```

## داشبورد

```bash
cd apps/web
npm install
npm run dev
```

وب‌اپ روی `http://127.0.0.1:3847` باز می‌شود (RTL، تم تیره و روشن، موبایل و دسکتاپ).

| مسیر | محتوا |
| --- | --- |
| `/` | صفحه معرفی: پنج ستون، امنیت، قیمت و کارمزد، سؤالات پرتکرار، پیش‌نمایش زنده سیگنال |
| `/dashboard` | راه‌اندازی مرحله‌ای حساب، موجودی و سود/زیان، بهترین سیگنال‌ها، ترس و طمع، پوزیشن‌ها و رویدادها |
| `/signals` | جدول ۲۰۰ کوین با فیلتر جهت، دسته، حداقل دقت و دیده‌بان |
| `/coins/[symbol]` | سیگنال کامل: نردبان رنج ورود و سه حد سود و حد ضرر، نمودار شمعی با سطوح، ترکیب «دقت واقعی»، تحلیل ۵ لایه، ماشین‌حساب سود خالص و لیکوئید (بر اساس مارجین یا درصد ریسک)، VCها و آنلاک |
| `/studio` | وزن‌دهی ۵ فاکتور، آستانه‌ها، بک‌تست آنی در برابر پیش‌فرض و Buy & Hold، آزمون پایداری روی ۲۵ کوین، ذخیره و فعال‌سازی |
| `/copy` و `/copy/[id]` | Auto-Bot و تریدرهای مرجع، پروفایل با منحنی بازده و معاملات، فرم اشتراک با قفل‌های ریسک اجباری |
| `/portfolio` | ربات‌ها با وضعیت و سقف تاریخی، پوزیشن‌های باز، ویرایش قفل‌ها |
| `/wallet` | Fuel Wallet، شبیه‌ساز تعاملی HWM (همان تابع تسویه)، اشتراک Pro، تاریخچه |
| `/exchanges` | ویزارد اتصال BingX / Toobit / LBank با بررسی مجوز برداشت و ساب‌اکانت |
| `/telegram` | اتصال با `/start TOKEN`، تنظیم اعلان‌ها، پیش‌نمایش پیام‌های ربات |

نکات داده:

- `lib/engine.ts` نسخه TypeScript همان `formula.py` است (سیگنال، ماشین‌حساب، بک‌تست بدون نگاه به آینده). «دقت واقعی» = ۵۰٪ نرخ برد تاریخی با انقباض بیزی `(wins + 5×0.45)/(n + 5)` + ۵۰٪ همگرایی فاکتورها؛ تعداد معامله کنار آن نشان داده می‌شود.
- `lib/fees.ts` کپی دقیق `hwm.ts` است؛ بستن پوزیشن در وب همان تسویه را اجرا می‌کند.
- `/api/market` قیمت را از CoinGecko و ترس و طمع را از alternative.me با کش ۶۰ ثانیه می‌گیرد (کلید اختیاری `COINGECKO_API_KEY`). اگر در دسترس نباشند، رابط صریحاً «داده نمونه» نشان می‌دهد.
- فهرست ۲۰۰ کوین (بدون استیبل‌کوین) با `python3 apps/web/scripts/generate_coins.py` ساخته می‌شود. تقویم آنلاک تا اتصال RootData برآورد نمونه است.
- تا وصل شدن پایپ‌لاین کندل، تاریخچه هر کوین با مولد قطعی ساخته می‌شود و به قیمت فعلی ختم می‌شود؛ تریدرهای مرجع و حساب کاربر نمایشی‌اند و در `localStorage` می‌مانند.
- نام کاربری ربات تلگرام با `NEXT_PUBLIC_TELEGRAM_BOT` تنظیم می‌شود.

## احراز هویت و حالت زنده وب

بدون `DATABASE_URL` وب در حالت نمایشی است (حساب در مرورگر). با آن، ورود، ثبت‌نام و همه تغییرات حساب از Postgres می‌آیند:

| متغیر | کاربرد |
| --- | --- |
| `DATABASE_URL` | اتصال Postgres (schema.sql، settlement.sql و auth.sql اجرا شده باشند) |
| `MASTER_KEY_HEX` | کلید ۳۲ بایتی AES-256-GCM برای کلید صرافی و راز TOTP؛ همان کلید execution-engine |
| `PRO_PRICE_USDT` | قیمت اشتراک ماهانه (پیش‌فرض ۲۹) |
| `NEXT_PUBLIC_TELEGRAM_BOT` | نام کاربری ربات تلگرام |

- رمز عبور با scrypt، نشست سمت سرور (فقط هش توکن در دیتابیس)، کوکی httpOnly، بررسی Origin روی همه درخواست‌های تغییردهنده.
- ورود دومرحله‌ای TOTP با جلوگیری از استفاده دوباره کد؛ ۵ کد اشتباه حساب را ۱۵ دقیقه قفل می‌کند.
- موجودی Fuel، سود و سقف تاریخی فقط با رویداد واقعی (واریز تأییدشده، تسویه معامله) تغییر می‌کنند و از وب قابل تنظیم نیستند.

## Worker صف‌ها (execution-engine)

```bash
cd services/execution-engine
DATABASE_URL=... MASTER_KEY_HEX=... npx tsx src/worker.ts
```

کلیدهای تازه را با probe اختصاصی صرافی بررسی و فقط در صورت بسته بودن قطعی مجوز برداشت فعال می‌کند (تا probe هر صرافی نوشته نشود، کلید رد می‌شود). درخواست‌های توقف اضطراری و بستن تکی را با `LISTEN` فوری اجرا و نتیجه واقعی هر نماد را ثبت می‌کند.

چک‌لیست صرافی روی حساب آزمایشی کوچک (پیش‌فرض فقط‌خواندنی):

```bash
EXCHANGE=BINGX API_KEY=... API_SECRET=... npx tsx scripts/exchange-checklist.ts
```

## API موتور تحلیل

مسیر `/api/v1/trend/allocation` وزن امروز «ربات روند BTC/ETH» را از قیمت‌های بسته شدن روزانه برمی‌گرداند (دور ۳ گزارش بک‌تست). همه مسیرها به‌جز `/health` هدر `X-API-Key` می‌خواهند (`QUANT_API_KEYS`، چند کلید با ویرگول برای چرخش). بدون کلید تنظیم‌شده درخواست‌ها رد می‌شوند. ربات تلگرام کلید را از `QUANT_API_KEY` می‌خواند.

## Persian portal

[Production site](https://quant-trade-fa.vercel.app) · [Source and deployment guide](apps/quant-trade-fa/README.md) · [Research snapshot and full archive](https://github.com/alireza-taheriF/quant-trade/releases/tag/portal-fa-v1.1)
