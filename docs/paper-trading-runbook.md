# راه‌اندازی Paper Trading زنده VT20 — دستورالعمل اجرا

پیش‌ثبت قفل‌شده: `services/backtest/alpha4/paper_vt20.json` (هش در `docs/phase6-report.md`). هر تصمیم روزانه هش همین فایل را در `rotation_decisions.strategy_sha256` ثبت می‌کند؛ اگر فایل عوض شود، ممیزی آن را «تغییر پیش‌ثبت» علامت می‌زند.

دو سرویس لازم است:

| سرویس | کار | زمان |
|---|---|---|
| `alpha4.live --daemon` (پایتون) | کندل روزانه بسته‌شده Binance → تصمیم VT20 → `rotation_orders` | هر روز بعد از ۰۰:۱۰ UTC (۰۳:۴۰ تهران)، با تلاش دوباره تا ۰۶:۰۰ UTC |
| `worker.ts` (Node) | runner مشترک: اجرای سفارش‌ها روی PaperExchange، دفتر، Kill Switch هر دقیقه، تلگرام | دائمی، هر ۶۰ ثانیه |

## پیش‌نیازها
- سرور با دسترسی به `api.binance.com` (داده عمومی و قیمت Paper). از بعضی کشورها این API مسدود است؛ گام ۴ همین را می‌آزماید.
- PostgreSQL پروژه (همان `docker compose up -d`)، Node 22، Python 3.13.

## ۱. کد و وابستگی‌ها
```bash
cd /opt && git clone -b claude/phase2-risk-infra git@github.com:alireza-taheriF/quant-trade.git && cd quant-trade
python3.13 -m venv .venv && .venv/bin/pip install -r services/backtest/requirements-live.txt
cd services/execution-engine && npm ci && cd ../..
```

## ۲. دیتابیس (یک بار؛ هر دو فایل امن برای اجرای دوباره‌اند)
```bash
export DATABASE_URL=postgresql://quant_user:...@localhost:5432/quant_saas
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f database/phase2.sql   # اگر قبلاً اعمال نشده
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f database/phase6.sql
```

## ۳. داده تاریخی برای کار زنده
سه زیپ داده بایننس تیم (همان ورودی فاز ۳B) را در `data/ohlcv-live` باز کنید (ساختار `binance/1d/*.parquet` حفظ شود):
```bash
mkdir -p data/ohlcv-live && for z in binance-ohlcv-1d.zip binance-ohlcv-4h-part1.zip binance-ohlcv-4h-part2.zip; do unzip -o "$z" -d data/ohlcv-live; done
```
BTC، ETH، BNB و SOL در زیپ‌ها نیستند؛ اولین اجرای گام ۴ آن‌ها را از ۲۰۲۰-۰۱-۰۱ از Binance دانلود می‌کند (همان قرارداد `quote_volume = close × volume`)، و هر روز فقط کندل‌های تازه اضافه می‌شوند.

## ۴. پیش‌آزمون (بدون DB، بدون معامله)
```bash
cd services/backtest
../../.venv/bin/python -m alpha4.live --store ../../data/ohlcv-live --dry-run
```
باید `data complete=True`، قیمت برای اکثر نمادها، و وضعیت رژیم و سبد هدف امروز را چاپ کند. خطای 451/403 یعنی Binance از این سرور در دسترس نیست.

## ۵. تلگرام (آزمون واقعی با توکن شما)
```bash
cd services/execution-engine
export TELEGRAM_BOT_TOKEN=...
npx tsx scripts/telegram_test.ts --find-chat          # اول در تلگرام به ربات /start بفرستید
npx tsx scripts/telegram_test.ts --chat-id <CHAT_ID>  # ۹ پیام نمونه: شروع، رژیم روشن، Rebalance، حد ضرر متحرک، رژیم خاموش، گزارش هفتگی، Kill Switch، توقف
```

## ۶. ساخت ربات Paper و اتصال تلگرام
کاربر باید در وب ثبت‌نام کرده باشد.
```bash
npx tsx scripts/vt20.ts create --email <ایمیل شما> --budget 1000
npx tsx scripts/vt20.ts link-telegram --email <ایمیل شما> --chat-id <CHAT_ID>   # پیام آزمون اتصال می‌فرستد
```

## ۷. روشن کردن
```bash
sudo mkdir -p /etc/quant && sudo cp deploy/vt20/vt20.env.example /etc/quant/vt20.env && sudo nano /etc/quant/vt20.env
sudo cp deploy/vt20/quant-worker.service deploy/vt20/vt20-daily.service /etc/systemd/system/
sudo systemctl daemon-reload && sudo systemctl enable --now quant-worker vt20-daily
journalctl -u quant-worker -u vt20-daily -f
```
(مسیرهای `/opt/quant-trade` و کاربر `quant` را در فایل‌های unit مطابق سرور خود تنظیم کنید.)
بدون systemd: در دو ترمینال/tmux با همان متغیرها `npx tsx src/worker.ts` (در execution-engine) و `python -m alpha4.live --store ../../data/ohlcv-live --daemon` (در backtest).

انتظار: پیام «🚀 شروع Paper Trading» در اولین دقیقه؛ اولین تصمیم بعد از ۰۰:۱۰ UTC بعدی؛ گزارش هفتگی دوشنبه‌ها.

## ۸. پایش و ممیزی
```bash
npx tsx scripts/vt20.ts status
cd ../backtest && ../../.venv/bin/python -m alpha4.paper_audit --store ../../data/ohlcv-live   # هفتگی
```
`paper_audit` همه معیارهای قفل‌شده را PASS / FAIL / PENDING می‌دهد (روز ۹۰ به بعد حکم نهایی).

## ۹. توقف
- خودکار: Kill Switch (۱۰٪ از اوج) یا عدم تطابق حسابداری → ربات `PAUSED_RISK` + پیام تلگرام (= رد فوری آزمون).
- دستی: `npx tsx scripts/vt20.ts stop --bot <id> --reason "..."`

## هشدارها
- `alpha4.live` و ربات‌ها را فقط یک نسخه اجرا کنید؛ تکرار تصمیم را کلید اصلی جدول جلوگیری می‌کند ولی دو worker هم‌زمان توصیه نمی‌شود.
- اگر تصمیم امروز تا ۰۲:۰۰ UTC ثبت نشود، runner هشدار تلگرام می‌دهد؛ سفارش‌های دیروز هرگز با تأخیر اجرا نمی‌شوند.
