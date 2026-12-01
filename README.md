# کوانت‌ترید

پلتفرم تحلیل پنج‌لایه و کپی‌ترید غیرحضانتی. هسته ریاضی، تسویه High-Water Mark، کانکتور CoinEx و BingX، ربات تلگرام، و داشبورد Next.js در همین مخزن هستند.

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
- **Execution Core** کارمزد را فقط روی سود بالای سقف تاریخی می‌گیرد: ۱۵٪ برای Auto-Bot (همه برای پلتفرم) و ۲۰٪ برای کپی از تریدر مرجع (۱۴٪ تریدر + ۶٪ پلتفرم). اگر موجودی Fuel تمام شود، معامله جدید متوقف می‌شود. حجم دنبال‌کننده نسبی است، ضرر روزانه و لغزش قیمت معامله را می‌بندند، و اهرم از سقف استراتژی بالاتر نمی‌رود. کلید API صرافی با AES-256-GCM رمز می‌شود. کانکتور CCXT برای CoinEx، BingX، Toobit و LBank کلید دارای مجوز برداشت را رد می‌کند، حد ضرر و حد سود را همراه سفارش می‌فرستد، و Panic Close پوزیشن‌های باز را با `reduceOnly` می‌بندد.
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

بازبینی فنی RFC و تصمیم‌های معماری در [`docs/rfc-review.md`](docs/rfc-review.md) است.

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

Quant Engine باید ۱۵ تست (۱۱ هسته + ۴ API) و Execution Core باید ۲۰ تست (تسویه، ریسک، رمزنگاری، کانکتور صرافی، و همگام‌سازی دفتر) را سبز کند.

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

داشبورد روی `http://127.0.0.1:3847` باز می‌شود. فهرست ۲۰۰ کوین، جستجو، تعویض افق، ماشین‌حساب، استودیو و تأیید Panic Close در همین صفحه هستند. اعداد قیمت و کیف پول نمونه حساب‌اند.
