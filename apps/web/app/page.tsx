import Link from "next/link";
import {
  ArrowLeft,
  BadgeCheck,
  Bell,
  Bot,
  Calculator,
  FlaskConical,
  Fuel,
  Gauge,
  KeyRound,
  Layers,
  Lock,
  Percent,
  Plug,
  Send,
  ShieldCheck,
  Siren,
  Users,
} from "lucide-react";
import { Logo } from "../components/shell/Logo";
import { LivePreview } from "../components/landing/LivePreview";
import { PRO_PRICE_USDT } from "../lib/fees";

const PILLARS = [
  {
    icon: Layers,
    title: "موتور تحلیل ۵لایه",
    body: "پشتوانه و VCها با زمان آنلاک، تکنیکال، دیتای فیوچرز، اخبار لحظه‌ای و ترس و طمع؛ جدا برای نوسان‌گیری و بلندمدت. خروجی: رنج ورود، ۳ حد سود، حد ضرر و نرخ برد واقعی سیگنال‌های مشابه.",
    href: "/signals",
  },
  {
    icon: FlaskConical,
    title: "استودیوی استراتژی",
    body: "وزن هر ۵ فاکتور را خودتان بچینید، همان لحظه روی تاریخچه بک‌تست بگیرید، پایداری را روی ۲۵ کوین بسنجید و استراتژی خودتان را فعال کنید.",
    href: "/studio",
  },
  {
    icon: Users,
    title: "کپی‌ترید دوگانه",
    body: "Auto-Bot سیگنال‌های سیستم را اجرا می‌کند یا معاملات تریدرهای تأییدشده را کپی می‌گیرید. اسپات و فیوچرز، روی CoinEx، BingX، Toobit و LBank.",
    href: "/copy",
  },
  {
    icon: Send,
    title: "ربات تلگرام متصل",
    body: "کارت سیگنال‌های دقیق، گزارش باز و بسته شدن معاملات، هشدار ریسک و بستن اضطراری همه پوزیشن‌ها از داخل تلگرام.",
    href: "/telegram",
  },
  {
    icon: Fuel,
    title: "کارمزد منصفانه",
    body: "فقط روی سود خالص جدید بالای سقف تاریخی (High-Water Mark): ۱۵٪ در Auto-Bot و ۲۰٪ در کپی از تریدر (۱۴٪ تریدر + ۶٪ پلتفرم).",
    href: "/wallet",
  },
];

const LOCKS = [
  { icon: KeyRound, t: "کلید بدون برداشت", d: "کلید API با مجوز برداشت رد می‌شود. پول از صرافی شما خارج نمی‌شود." },
  { icon: Percent, t: "حجم‌گذاری نسبی", d: "همان درصد موجودی تریدر مرجع، با سقفی که خودتان تعیین می‌کنید." },
  { icon: Siren, t: "سقف ضرر روزانه", d: "با رسیدن زیان روز به حد انتخابی، ورود جدید تا فردا بسته می‌شود." },
  { icon: Gauge, t: "محافظ لغزش قیمت", d: "اگر قیمت اجرا از سیگنال دور شده باشد، سفارش فرستاده نمی‌شود." },
  { icon: Lock, t: "سقف اهرم", d: "اهرم هیچ معامله‌ای از سقف شما بالاتر نمی‌رود." },
  { icon: ShieldCheck, t: "Panic Close", d: "یک دکمه، در وب یا تلگرام: همه پوزیشن‌ها با reduceOnly بسته می‌شوند." },
];

const FAQ = [
  {
    q: "«نرخ برد واقعی» دقیقاً چیست؟",
    a: "از همه سیگنال‌های واقعی ۱۲ ماه اخیر که همین افق، همین جهت و همین قدرت امتیاز را داشتند، چند درصد قبل از حد ضرر به حد سود ۱ رسیدند؛ کنارش تعداد نمونه هم نوشته می‌شود. حد سود ۱ و حد ضرر فاصله برابر دارند، پس ۵۰٪ یعنی شانس. این عدد از داده واقعی بازار اندازه‌گیری می‌شود، نه از فرمول، و تضمین آینده نیست.",
  },
  {
    q: "پول من کجاست؟ اگر پلتفرم هک شود چه؟",
    a: "پول در حساب صرافی خود شماست. پلتفرم فقط کلیدی دارد که می‌تواند سفارش بگذارد، نه برداشت. کلید با AES-256-GCM رمز می‌شود و پیشنهاد می‌کنیم دسترسی آن را به IP سرور پلتفرم محدود کنید.",
  },
  {
    q: "کارمزد با High-Water Mark یعنی چه؟",
    a: "اگر ۱۰۰ دلار سود کنید، کارمزد می‌دهید. اگر بعد ۴۰ دلار ضرر کنید و دوباره ۶۰ دلار سود، برای آن ۶۰ دلار کارمزدی نمی‌دهید چون فقط ضرر را جبران کرده‌اید. کارمزد فقط روی سود بالای بیشترین سود قبلی گرفته می‌شود.",
  },
  {
    q: "Fuel Wallet چرا لازم است؟",
    a: "چون پلتفرم به حساب صرافی شما دسترسی برداشت ندارد، کارمزد را از کیف پول جداگانه‌ای که با USDT (TRC20 یا BEP20) شارژ می‌کنید کم می‌کند. اگر Fuel تمام شود، ربات پوزیشن جدید باز نمی‌کند ولی پوزیشن‌های باز را رها نمی‌کند.",
  },
  {
    q: "چرا کپی‌ترید فقط روی ساب‌اکانت؟",
    a: "صرافی در حالت One-way برای هر نماد یک پوزیشن خالص می‌بیند. اگر روی همان حساب دستی هم معامله کنید، سهم ربات و شما قابل تفکیک نیست و سود و کارمزد اشتباه حساب می‌شود. ساب‌اکانت این مشکل را کامل حل می‌کند.",
  },
  {
    q: "تریدرهای مرجع چطور تأیید می‌شوند؟",
    a: "عملکرد از fillهای واقعی صرافی با کلید فقط‌خواندنی جمع می‌شود و تریدر نمی‌تواند آن را ویرایش کند. حداقل ۹۰ روز سابقه، احراز هویت و افت حداکثر قابل قبول شرط ورود است.",
  },
];

export default function Landing() {
  return (
    <div className="overflow-x-hidden">
      <header className="sticky top-0 z-40 border-b border-line/60 bg-bg/75 backdrop-blur-xl">
        <div className="mx-auto flex h-16 max-w-6xl items-center gap-6 px-4 sm:px-6">
          <Logo />
          <nav className="hidden flex-1 items-center gap-6 text-sm text-muted md:flex">
            <a href="#features" className="hover:text-ink">امکانات</a>
            <a href="#security" className="hover:text-ink">امنیت</a>
            <a href="#pricing" className="hover:text-ink">کارمزد و قیمت</a>
            <a href="#faq" className="hover:text-ink">سؤالات</a>
          </nav>
          <div className="mr-auto flex items-center gap-2 md:mr-0">
            <Link href="/signals" className="hidden rounded-xl px-3 py-2 text-sm font-semibold text-muted hover:text-ink sm:block">
              سیگنال‌ها
            </Link>
            <Link href="/dashboard" className="rounded-xl bg-brand px-4 py-2.5 text-sm font-bold text-brand-ink shadow-[0_8px_24px_-10px_rgb(var(--brand)/0.7)] transition hover:brightness-110">
              ورود به داشبورد
            </Link>
          </div>
        </div>
      </header>

      {/* Hero */}
      <section className="relative">
        <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_top,rgb(var(--brand)/0.14),transparent_60%)]" />
        <div className="relative mx-auto grid max-w-6xl items-center gap-12 px-4 pb-16 pt-12 sm:px-6 lg:grid-cols-[1.1fr_1fr] lg:pb-24 lg:pt-20">
          <div>
            <span className="chip mb-5 border-brand/30 bg-brand/10 text-brand">
              <BadgeCheck size={13} /> غیرحضانتی • پول در صرافی خودتان
            </span>
            <h1 className="text-[2rem] font-extrabold leading-[1.35] tracking-tight sm:text-5xl sm:leading-[1.3]">
              روی چه کوینی، با چه ریسکی،
              <br />
              <span className="bg-gradient-to-l from-brand to-info bg-clip-text text-transparent">با چه دقتی</span> وارد شوید.
            </h1>
            <p className="mt-5 max-w-xl text-base leading-8 text-muted">
              دستیار کوانت و مارکت‌پلیس کپی‌ترید بومی برای تریدرهای ایرانی: تحلیل ۵لایه ۲۰۰ رمزارز برتر، استراتژی‌سازی با بک‌تست آنی، و اجرای امن و خودکار روی حساب صرافی خودتان.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Link href="/dashboard" className="inline-flex h-12 items-center gap-2 rounded-xl bg-brand px-6 font-bold text-brand-ink shadow-[0_12px_32px_-12px_rgb(var(--brand)/0.8)] transition hover:brightness-110">
                شروع رایگان <ArrowLeft size={18} />
              </Link>
              <Link href="/signals" className="inline-flex h-12 items-center gap-2 rounded-xl border border-line bg-surface px-6 font-bold transition hover:border-brand/50">
                دیدن سیگنال‌های امروز
              </Link>
            </div>
            <div className="mt-10 flex flex-wrap items-center gap-x-6 gap-y-3 text-xs text-muted">
              <span>صرافی‌های پشتیبانی‌شده:</span>
              {["CoinEx", "BingX", "Toobit", "LBank"].map((e) => (
                <span key={e} className="num text-sm font-bold text-ink/80">
                  {e}
                </span>
              ))}
            </div>
          </div>
          <LivePreview />
        </div>
      </section>

      {/* اعداد */}
      <section className="border-y border-line/60 bg-surface/50">
        <div className="mx-auto grid max-w-6xl grid-cols-2 gap-6 px-4 py-8 text-center sm:px-6 md:grid-cols-4">
          {[
            ["۲۰۰", "رمزارز تحلیل‌شده"],
            ["۵", "لایه تحلیل مستقل"],
            ["۴", "صرافی متصل"],
            ["۰", "دسترسی برداشت"],
          ].map(([n, l]) => (
            <div key={l}>
              <div className="text-3xl font-extrabold text-brand">{n}</div>
              <div className="mt-1 text-xs text-muted">{l}</div>
            </div>
          ))}
        </div>
      </section>

      {/* ستون‌ها */}
      <section id="features" className="mx-auto max-w-6xl scroll-mt-20 px-4 py-20 sm:px-6">
        <div className="mx-auto max-w-2xl text-center">
          <h2 className="text-2xl font-extrabold sm:text-3xl">پنج ستون، یک محیط ساده</h2>
          <p className="mt-3 text-sm leading-7 text-muted">به‌جای سیگنال مبهم، عدد شفاف. به‌جای سپردن پول، کلید بدون برداشت. به‌جای کارمزد ثابت، سهم از سود واقعی.</p>
        </div>
        <div className="mt-12 grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {PILLARS.map((p, i) => (
            <Link
              key={p.title}
              href={p.href}
              className={`card group p-6 transition hover:-translate-y-1 hover:border-brand/40 ${i === 0 ? "lg:col-span-2 lg:row-span-1" : ""}`}
            >
              <span className="grid h-12 w-12 place-items-center rounded-2xl bg-brand/10 text-brand transition group-hover:bg-brand group-hover:text-brand-ink">
                <p.icon size={22} />
              </span>
              <h3 className="mt-5 text-lg font-bold">{p.title}</h3>
              <p className="mt-2 text-sm leading-7 text-muted">{p.body}</p>
              <span className="mt-4 inline-flex items-center gap-1 text-xs font-bold text-brand opacity-0 transition group-hover:opacity-100">
                ببینید <ArrowLeft size={13} />
              </span>
            </Link>
          ))}
        </div>
      </section>

      {/* مراحل */}
      <section className="border-y border-line/60 bg-surface/40">
        <div className="mx-auto max-w-6xl px-4 py-20 sm:px-6">
          <h2 className="text-center text-2xl font-extrabold sm:text-3xl">در سه قدم راه بیفتید</h2>
          <div className="mt-12 grid gap-6 md:grid-cols-3">
            {[
              { icon: Plug, t: "صرافی را وصل کنید", d: "یک ساب‌اکانت بسازید و کلید API با دسترسی خواندن و معامله (بدون برداشت) ثبت کنید." },
              { icon: Bot, t: "منبع معامله را انتخاب کنید", d: "Auto-Bot با استراتژی پیش‌فرض یا شخصی، یا یکی از تریدرهای مرجع تأییدشده. قفل‌های ریسک را تنظیم کنید." },
              { icon: Bell, t: "از تلگرام دنبال کنید", d: "هر ورود، خروج و هشدار ریسک در تلگرام می‌رسد؛ توقف اضطراری هم همان‌جاست." },
            ].map((s, i) => (
              <div key={s.t} className="relative rounded-3xl border border-line bg-surface p-6">
                <span className="absolute left-6 top-6 text-5xl font-extrabold text-line">{["۱", "۲", "۳"][i]}</span>
                <span className="grid h-11 w-11 place-items-center rounded-2xl bg-info/10 text-info">
                  <s.icon size={20} />
                </span>
                <h3 className="mt-5 font-bold">{s.t}</h3>
                <p className="mt-2 text-sm leading-7 text-muted">{s.d}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* امنیت */}
      <section id="security" className="mx-auto max-w-6xl scroll-mt-20 px-4 py-20 sm:px-6">
        <div className="grid gap-10 lg:grid-cols-[1fr_1.4fr] lg:items-center">
          <div>
            <span className="chip border-long/30 bg-long/10 text-long">
              <ShieldCheck size={13} /> قفل‌های امنیتی اجباری
            </span>
            <h2 className="mt-4 text-2xl font-extrabold leading-tight sm:text-3xl">ربات فقط همان کاری را می‌کند که شما اجازه داده‌اید.</h2>
            <p className="mt-4 text-sm leading-8 text-muted">
              هیچ اشتراکی بدون این قفل‌ها فعال نمی‌شود. هر سفارش قبل از ارسال از فیلتر ضرر روزانه، لغزش و سقف اهرم رد می‌شود و حد ضرر و سود همراه خود سفارش روی صرافی ثبت می‌شود؛ اگر ثبت محافظ شکست بخورد، پوزیشن فوراً بسته می‌شود.
            </p>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            {LOCKS.map((l) => (
              <div key={l.t} className="card flex gap-3 p-4">
                <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-long/10 text-long">
                  <l.icon size={18} />
                </span>
                <div>
                  <div className="text-sm font-bold">{l.t}</div>
                  <p className="mt-1 text-xs leading-6 text-muted">{l.d}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* قیمت */}
      <section id="pricing" className="scroll-mt-20 border-t border-line/60 bg-surface/40">
        <div className="mx-auto max-w-6xl px-4 py-20 sm:px-6">
          <div className="mx-auto max-w-2xl text-center">
            <h2 className="text-2xl font-extrabold sm:text-3xl">شفاف و منصفانه</h2>
            <p className="mt-3 text-sm leading-7 text-muted">وقتی شما سود نمی‌کنید، ما هم کارمزد عملکرد نمی‌گیریم.</p>
          </div>
          <div className="mt-12 grid gap-4 lg:grid-cols-3">
            <div className="card p-6">
              <div className="text-sm font-bold text-muted">رایگان</div>
              <div className="mt-3 text-3xl font-extrabold">۰</div>
              <ul className="mt-6 space-y-2.5 text-sm text-muted">
                <li>• سیگنال ۲۰ کوین برتر</li>
                <li>• ماشین‌حساب سود خالص و لیکوئید</li>
                <li>• یک بک‌تست در روز در استودیو</li>
                <li>• کپی‌ترید و Auto-Bot با کارمزد عملکرد</li>
              </ul>
              <Link href="/dashboard" className="mt-8 block rounded-xl border border-line py-3 text-center text-sm font-bold transition hover:border-brand/50">
                شروع
              </Link>
            </div>
            <div className="card relative border-brand/50 p-6 shadow-[0_24px_60px_-30px_rgb(var(--brand)/0.6)]">
              <span className="absolute -top-3 right-6 rounded-full bg-brand px-3 py-1 text-[11px] font-extrabold text-brand-ink">پیشنهاد تریدرهای حرفه‌ای</span>
              <div className="text-sm font-bold text-brand">Pro</div>
              <div className="mt-3 text-3xl font-extrabold">
                {PRO_PRICE_USDT.toLocaleString("fa-IR")} <span className="text-base font-medium text-muted">USDT / ماه</span>
              </div>
              <ul className="mt-6 space-y-2.5 text-sm text-muted">
                <li>• سیگنال کامل ۲۰۰ کوین در هر دو افق</li>
                <li>• استودیو و آزمون پایداری بدون محدودیت</li>
                <li>• Auto-Bot با استراتژی شخصی</li>
                <li>• هشدار تلگرام با فیلتر دقت دلخواه</li>
              </ul>
              <Link href="/wallet" className="mt-8 block rounded-xl bg-brand py-3 text-center text-sm font-bold text-brand-ink transition hover:brightness-110">
                فعال‌سازی Pro
              </Link>
            </div>
            <div className="card p-6">
              <div className="text-sm font-bold text-muted">کارمزد عملکرد (High-Water Mark)</div>
              <div className="mt-4 space-y-4">
                <div className="flex items-center justify-between rounded-2xl bg-surface-2 p-4">
                  <span className="flex items-center gap-2 text-sm font-semibold">
                    <Bot size={17} className="text-brand" /> Auto-Bot
                  </span>
                  <span className="text-xl font-extrabold">۱۵٪</span>
                </div>
                <div className="rounded-2xl bg-surface-2 p-4">
                  <div className="flex items-center justify-between">
                    <span className="flex items-center gap-2 text-sm font-semibold">
                      <Users size={17} className="text-info" /> کپی از تریدر
                    </span>
                    <span className="text-xl font-extrabold">۲۰٪</span>
                  </div>
                  <div className="mt-3 flex h-2 overflow-hidden rounded-full" dir="ltr">
                    <div className="w-[70%] bg-info" />
                    <div className="w-[30%] bg-brand" />
                  </div>
                  <div className="mt-2 flex justify-between text-[11px] text-muted">
                    <span>۱۴٪ تریدر</span>
                    <span>۶٪ پلتفرم</span>
                  </div>
                </div>
                <p className="text-xs leading-6 text-muted">فقط روی سود خالص جدید بالای سقف تاریخی، از Fuel Wallet. زیان کارمزد ندارد.</p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* سؤالات */}
      <section id="faq" className="mx-auto max-w-3xl scroll-mt-20 px-4 py-20 sm:px-6">
        <h2 className="text-center text-2xl font-extrabold sm:text-3xl">سؤالات پرتکرار</h2>
        <div className="mt-10 space-y-3">
          {FAQ.map((f) => (
            <details key={f.q} className="card group p-5 [&_summary::-webkit-details-marker]:hidden">
              <summary className="flex cursor-pointer list-none items-center justify-between gap-4 font-bold">
                {f.q}
                <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-surface-2 text-muted transition group-open:rotate-45">+</span>
              </summary>
              <p className="mt-3 text-sm leading-8 text-muted">{f.a}</p>
            </details>
          ))}
        </div>
      </section>

      {/* CTA */}
      <section className="mx-auto max-w-6xl px-4 pb-20 sm:px-6">
        <div className="relative overflow-hidden rounded-3xl border border-brand/30 bg-gradient-to-l from-brand/20 via-info/10 to-surface p-8 text-center sm:p-12">
          <Calculator className="mx-auto text-brand" size={32} />
          <h2 className="mt-4 text-2xl font-extrabold sm:text-3xl">قبل از ورود، عدد واقعی را ببینید.</h2>
          <p className="mx-auto mt-3 max-w-xl text-sm leading-7 text-muted">رنج ورود، سه هدف، حد ضرر، سود خالص بعد از کارمزد و قیمت لیکوئید؛ برای هر کدام از ۲۰۰ کوین.</p>
          <Link href="/dashboard" className="mt-7 inline-flex h-12 items-center gap-2 rounded-xl bg-brand px-7 font-bold text-brand-ink transition hover:brightness-110">
            ورود به داشبورد <ArrowLeft size={18} />
          </Link>
        </div>
      </section>

      <footer className="border-t border-line/60">
        <div className="mx-auto flex max-w-6xl flex-col gap-6 px-4 py-10 text-xs leading-6 text-muted sm:px-6 md:flex-row md:items-start md:justify-between">
          <div className="max-w-md">
            <Logo />
            <p className="mt-4">
              کوانت‌ترید ابزار تحلیل و اجرای خودکار است، نه مشاور سرمایه‌گذاری. معامله رمزارز، به‌ویژه با اهرم، پرریسک است و ممکن است بخش زیادی از سرمایه از دست برود. عملکرد گذشته تضمین آینده نیست.
            </p>
          </div>
          <div className="grid grid-cols-2 gap-8">
            <div className="space-y-2">
              <div className="font-bold text-ink">محصول</div>
              <Link href="/signals" className="block hover:text-ink">سیگنال‌ها</Link>
              <Link href="/studio" className="block hover:text-ink">استودیو</Link>
              <Link href="/copy" className="block hover:text-ink">کپی‌ترید</Link>
            </div>
            <div className="space-y-2">
              <div className="font-bold text-ink">حساب</div>
              <Link href="/exchanges" className="block hover:text-ink">اتصال صرافی</Link>
              <Link href="/wallet" className="block hover:text-ink">کیف پول Fuel</Link>
              <Link href="/telegram" className="block hover:text-ink">ربات تلگرام</Link>
            </div>
          </div>
        </div>
        <div className="border-t border-line/60 py-4 text-center text-[11px] text-muted">© ۱۴۰۵ کوانت‌ترید</div>
      </footer>
    </div>
  );
}
