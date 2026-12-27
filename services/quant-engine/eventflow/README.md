# سنجش جریان معاملات و رویدادهای خبری

آزمون روی داده‌های توسعهٔ ۲۰۲۲ تا ۲۰۲۴ انجام شد. سال‌های ۲۰۲۵ و ۲۰۲۶ در آموزش و ارزیابی این مدل‌ها استفاده نشدن. داده‌های ثبت‌شدهٔ زنده فقط نمونهٔ آرشیو هستن و وارد بک‌تست نشدن. هیچ نسخه‌ای از فیلترهای قبولی عبور نکرد.

در فایل portfolios.csv هر ردیف با ۱۰۰۰ تتر شروع می‌شه و سرمایه بین بیت‌کوین، اتریوم و سولانا به‌طور مساوی تقسیم شده. ورود یک ساعت بعد از سیگنال و خروج ۶ یا ۲۴ ساعت بعد از ورود انجام شده. هزینهٔ هر سمت ۰٫۱۵٪ و در آزمون فشار ۰٫۳۰٪ بوده. ستون win فقط معاملات بسته‌شده رو می‌سنجه. ستون accuracy در metrics.csv شامل تمام ساعت‌ها، حتی زمان‌هایی که معامله‌ای انجام نشده هم هست. در روش انتخابی، موندن روی ۱۰۰۰ تتر بدون هیچ معامله‌ای موفقیت نیست.

مدل base از قیمت، حجم و اندیکاتورها استفاده می‌کنه. flow فشار معاملات انجام‌شده، تعداد معاملات و اندازهٔ نسبی‌شون رو اضافه می‌کنه. events از تیترهای مرتبط با بیت‌کوین روی Hacker News و تصمیم‌های فدرال رزرو استفاده می‌کنه. both همهٔ این اطلاعات رو ترکیب می‌کنه. delayed تأخیر تیترها رو از یک به ۲۴ ساعت تغییر می‌ده. زمان ارسال تیترها با اولین دریافت واقعی فرق داره و احتمال ویرایش یا حذف وجود داره. این آرشیو پوشش کامل اخبار کریپتو نداره.

اختلاف مثبت بریر یعنی خطای بیشتر از مدل پایه. حدود گزارش‌شده با ۲۰۰۰ بار نمونه‌گیری مجدد بلوک‌های هفت‌روزه از میانگین خطای روزانه و بدون تصحیح مقایسه‌های متعدد محاسبه شدن. معاملات هم‌پوشان بین ارزها مستقل نیستن. قیمت اجرای واقعی، عمق تاریخی سفارش‌ها و اثر اندازه سفارش قابل بازسازی نبودن.

## Reproduce

From services/quant-engine with Python 3.12. The results directory is at the archive root.
The frozen event matrix avoids retrieving mutable news pages. Candle hashes must match.
Use separate directories for the input snapshot and regenerated outputs.

```bash
python -m pip install -r research/requirements.txt pytest
export OMP_NUM_THREADS=2 OPENBLAS_NUM_THREADS=1
python -m forward.fetch ../../results ../../results/bars.json
python -m eventflow.run ../../results out
python -m pytest -q eventflow forward/test_lab.py tests/test_news.py
python -m eventflow.capture observations.sqlite
```

Append --loop to the last command for repeated public-data capture while the process runs.
Every observation has a receipt time and earliest availability. Never assign a late
snapshot to an earlier market decision. For edited news use the last visible version
per URL at the cutoff. Depth snapshots are receipt-time observations of the top
20 levels, not exchange event histories. The included sample.sqlite omits news text
and article URLs from payloads. The capture runs only when invoked and does not send orders or alerts.
