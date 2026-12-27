# راه‌اندازی Paper Trading زنده VT20 — بدون هزینه (Neon + GitHub Actions + Vercel)

پیش‌ثبت قفل‌شده: `services/backtest/alpha4/paper_vt20.json` (هش در `docs/phase6-report.md`). هر تصمیم روزانه هش همین فایل را ثبت می‌کند؛ اگر فایل عوض شود، ممیزی آن را «تغییر پیش‌ثبت» علامت می‌زند.

```
GitHub Actions ──▶ vt20-daily   (۰۰:۱۰ UTC)  داده ۴۰۰ روز از data-api.binance.vision → تصمیم → یک تیک اجرا → ممیزی
               └─▶ vt20-monitor (هر ساعت :۳۷)  یک تیک: Kill Switch، تطبیق حسابداری، Equity، گزارش هفتگی، تصمیم جاافتاده
Neon Postgres  ◀── همه وضعیت: دفتر، حساب Paper، تصمیم‌ها، وضعیت استراتژی
Vercel         ──▶ وب (apps/web) روی همان دیتابیس
Telegram       ◀── پیام‌ها
```
هیچ فایل Parquet نگه داشته نمی‌شود؛ هر اجرا داده لازم را مستقیم از API می‌گیرد.

## ۱. دیتابیس رایگان Neon
1. در neon.tech ثبت‌نام → **New Project** (Postgres 16، منطقه US East — نزدیک GitHub Actions).
2. از **Connection Details** دو رشته را بردارید:
   - **Pooled** (میزبان با `-pooler`) برای Vercel.
   - **Direct** (بدون `-pooler`) برای GitHub Actions.
   هر دو باید `?sslmode=require` داشته باشند.

## ۲. Secrets در GitHub
مخزن → **Settings → Secrets and variables → Actions → New repository secret**:

| نام | مقدار |
|---|---|
| `DATABASE_URL` | رشته Direct نئون |
| `TELEGRAM_BOT_TOKEN` | توکن ربات از @BotFather |
| `TELEGRAM_CHAT_ID` | شناسه چت شما (به ربات /start بفرستید، بعد `https://api.telegram.org/bot<TOKEN>/getUpdates` → `chat.id`) |

workflowهای زمان‌بندی‌شده فقط روی شاخه پیش‌فرض مخزن اجرا می‌شوند: شاخه `claude/phase2-risk-infra` را merge کنید یا موقتاً شاخه پیش‌فرض کنید.

## ۳. مایگریشن، پیش‌آزمون، تلگرام، ساخت ربات (همه از تب Actions)
**Actions → vt20-setup → Run workflow**:
- `migrate`: برای دیتابیس خالی نئون `empty-database`.
- `dry_run`: روشن. باید `data complete=True` و رژیم و سبد هدف امروز را نشان دهد. خطای 451/403 یعنی داده در دسترس نیست.
- `telegram_test`: روشن. ۹ پیام نمونه به چت شما می‌آید.
- `operator_email`: ایمیل شما. ربات PAPER با بودجه ۱٬۰۰۰ دلار ساخته می‌شود.

## ۴. روشن کردن
workflowهای `vt20-daily` و `vt20-monitor` با رسیدن به شاخه پیش‌فرض خودکار فعال‌اند. برای شروع فوری: **Actions → vt20-monitor → Run workflow** (پیام «🚀 شروع Paper Trading» و، اگر تصمیم امروز نیست، ساخت و اجرای آن).

## ۵. وب روی Vercel
1. vercel.com → **Add New → Project** → همین مخزن.
2. **Root Directory**: `apps/web` (Framework: Next.js؛ Build: `npm run build`).
3. **Environment Variables**:

| نام | لازم | مقدار |
|---|---|---|
| `DATABASE_URL` | بله | رشته **Pooled** نئون |
| `MASTER_KEY_HEX` | بله | ۶۴ رقم hex تصادفی (`openssl rand -hex 32`) — رمزنگاری کلیدهای API کاربران؛ بعد از اولین کلید ذخیره‌شده عوض نشود |
| `NEXT_PUBLIC_TELEGRAM_BOT` | توصیه | نام کاربری ربات تلگرام (بدون @) |
| `BINANCE_PUBLIC_API` | اختیاری | پیش‌فرض `https://data-api.binance.vision/api/v3` |
| `DATA_EXCHANGES` | اختیاری | پیش‌فرض `binance,bingx` |
| `COINGECKO_API_KEY` | اختیاری | برای `/api/market` |
| `PAPER_INITIAL_USDT` | اختیاری | نمایش موجودی Paper ربات‌های غیر VT20 (پیش‌فرض ۱۰٬۰۰۰) |
| `PRO_PRICE_USDT` | اختیاری | قیمت اشتراک (پیش‌فرض ۲۹) |

`INSECURE_COOKIES` را روی Vercel تنظیم نکنید. برای حالت Paper، متغیر `ALLOW_REAL_ORDERS` را روی Vercel و اجرای Worker تنظیم نکنید. پیش‌بینی‌های واچ‌لیست آزمایشی‌اند و معیار سودآوری تأییدشده ندارند. برای به‌روزرسانی ساختار پایگاه دادهٔ واچ‌لیست، `database/watchlist.sql` را اجرا کنید.

## پایش
- تلگرام: تصمیم و Rebalance، حد ضرر متحرک، تغییر رژیم، گزارش هفتگی دوشنبه، Kill Switch، هشدار نبود تصمیم.
- هر اجرای `vt20-daily` فایل `paper-audit-*.json` (همه معیارهای ۹۰ روزه، PASS/FAIL/PENDING) را به‌عنوان Artifact نگه می‌دارد.
- توقف دستی (محلی، با همان `DATABASE_URL`): `cd services/execution-engine && npx tsx scripts/vt20.ts stop --bot <id>`.

## محدودیت‌های اجرای رایگان
- **پایش ساعتی:** Kill Switch و Equity هر ساعت بررسی می‌شوند، نه هر دقیقه؛ افت بین دو پایش می‌تواند از ۱۰٪ بیشتر شود (در پیش‌ثبت ثبت شده).
- **تأخیر GitHub:** اجرای زمان‌بندی‌شده ممکن است دیر یا گاهی حذف شود؛ پایش ساعتی تصمیم جاافتاده را می‌سازد و بعد از ۰۲:۰۰ UTC هشدار می‌دهد. سفارش دیروز هرگز با تأخیر اجرا نمی‌شود.
- **۶۰ روز بی‌فعالیت:** در مخزن عمومی، GitHub زمان‌بندی‌ها را بعد از ۶۰ روز بدون فعالیت مخزن خاموش می‌کند (آزمون ۹۰ روزه است). هر کامیت/پوش شمارنده را صفر می‌کند؛ یا بعد از خاموش شدن از تب Actions دوباره Enable کنید.
- **دقیقه‌های رایگان:** مخزن خصوصی ۲٬۰۰۰ دقیقه در ماه دارد؛ برآورد مصرف ~۸۰۰–۱٬۰۰۰ دقیقه (پایش ~۱ دقیقه × ۷۲۰ + روزانه ~۳ دقیقه × ۳۰). مخزن عمومی محدودیتی ندارد.
- **Neon رایگان:** دیتابیس بعد از چند دقیقه بیکاری خاموش می‌شود و با اولین اتصال (چند ثانیه) روشن؛ مشکلی برای اجرای ساعتی نیست.

## جایگزین: سرور همیشه‌روشن
`deploy/vt20/*.service` با همان دستورها: `npx tsx src/worker.ts` (پایش دقیقه‌ای) و `python -m alpha4.live --daemon --fetch-days 400`. برای پول واقعی همین حالت لازم است (`docs/pre-live-checklist.md`).
