# Crypto Quant SaaS — هسته بخش اول

موتور کمی سیگنال پنج‌فاکتوره، بک‌تست، ماشین‌حساب سود، و تسویه High-Water Mark با کیف پول کارمزد (Fuel Wallet) و قفل‌های ریسک. این مخزن بخش اول است: زیرساخت Docker، اسکیمای TimescaleDB، Quant Engine (Python/FastAPI) و Execution Core (TypeScript).

## چه چیزی داخل است

- **Quant Engine** امتیاز فاندامنتال، تکنیکال، مشتقه، اخبار (با افت زمانی نمایی) و سنتیمنت معکوس ترس/طمع را ترکیب می‌کند، جهت LONG / SHORT / NEUTRAL و رنج ورود، حد ضرر و سه هدف را از ATR می‌سازد، سود خالص و قیمت لیکوئید را حساب می‌کند، و بک‌تست استراتژی را برمی‌گرداند.
- **Execution Core** کارمزد را فقط روی سود بالای سقف تاریخی می‌گیرد: ۱۵٪ برای Auto-Bot (همه برای پلتفرم) و ۲۰٪ برای کپی از تریدر مرجع (۱۴٪ تریدر + ۶٪ پلتفرم). اگر موجودی Fuel تمام شود، معامله جدید متوقف می‌شود. حجم دنبال‌کننده نسبی است، ضرر روزانه و لغزش قیمت معامله را می‌بندند، و اهرم از سقف استراتژی بالاتر نمی‌رود. کلید API صرافی با AES-256-GCM رمز می‌شود.
- **دیتابیس** کاربران، لینک تلگرام، کلید صرافی، ۲۰۰ کوین و فاندامنتال، کندل‌های TimescaleDB، استراتژی و سیگنال، مارکت‌پلیس کپی‌ترید، دفتر معاملات، Fuel Wallet، ردیاب HWM و دفتر کارمزد را پوشش می‌دهد.

## پیش‌نیاز

- Docker و Docker Compose
- Python 3.12
- Node.js 22

## بالا آوردن دیتابیس

```bash
docker compose up -d
```

Postgres (TimescaleDB) روی پورت `5432` و Redis روی `6379` بالا می‌آید. اسکیما هنگام اولین ساخت volume از `database/schema.sql` اجرا می‌شود.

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

Quant Engine باید ۱۰ تست (۷ تست هسته به‌علاوه پوشش سه مسیر API) و Execution Core باید ۵ تست را سبز کند.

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
