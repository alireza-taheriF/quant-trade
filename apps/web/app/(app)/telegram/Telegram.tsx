"use client";

import { useMemo } from "react";
import { Bell, CheckCircle2, Copy, ExternalLink, Send, Unlink } from "lucide-react";
import { useStore } from "../../../lib/store";
import { useAnalyses } from "../../../lib/hooks";
import { faNum, fmtPct, fmtPrice } from "../../../lib/format";
import { Badge, Button, Card, Notice, PageHeader, Slider, Switch } from "../../../components/ui/primitives";

const BOT = process.env.NEXT_PUBLIC_TELEGRAM_BOT || "QuantTradeBot";

export function Telegram() {
  const { account, update, toast, log } = useStore();
  const tg = account.telegram;
  const analyses = useAnalyses("SHORT_TERM");
  const sample = useMemo(() => analyses.filter((a) => a.signal.actionable).sort((a, b) => b.signal.confidence - a.signal.confidence)[0], [analyses]);
  const link = `https://t.me/${BOT}?start=${tg.token}`;

  const setPref = <K extends keyof typeof tg.prefs>(k: K, v: (typeof tg.prefs)[K]) =>
    update((a) => ({ ...a, telegram: { ...a.telegram, prefs: { ...a.telegram.prefs, [k]: v } } }));

  return (
    <div className="space-y-4">
      <PageHeader
        title="ربات تلگرام"
        subtitle="کارت سیگنال، گزارش باز و بسته شدن معاملات، هشدار ریسک و دکمه بستن اضطراری، مستقیم در تلگرام."
      />
      <div className="grid gap-4 lg:grid-cols-[1fr_380px]">
        <div className="space-y-4">
          <Card
            title="اتصال حساب"
            action={tg.linked ? <Badge tone="long"><CheckCircle2 size={12} /> متصل</Badge> : <Badge tone="warn">متصل نیست</Badge>}
          >
            {tg.linked ? (
              <div className="flex flex-wrap items-center justify-between gap-3">
                <p className="text-sm text-muted">
                  حساب به <b className="num text-ink">@{tg.username}</b> وصل است.
                </p>
                <Button
                  variant="outline"
                  onClick={() => {
                    update((a) => ({ ...a, telegram: { ...a.telegram, linked: false, username: undefined, token: Math.random().toString(36).slice(2, 18) } }));
                    toast("اتصال تلگرام قطع شد", "warn");
                  }}
                >
                  <Unlink size={15} /> قطع اتصال
                </Button>
              </div>
            ) : (
              <div className="space-y-4">
                <ol className="space-y-2 text-sm text-muted">
                  <li>۱. دکمه زیر را بزنید تا ربات در تلگرام باز شود.</li>
                  <li>۲. در ربات «Start» را بزنید. کد یکبارمصرف اتصال خودکار فرستاده می‌شود.</li>
                  <li>۳. پیام تأیید را در ربات می‌بینید و این صفحه به‌روز می‌شود.</li>
                </ol>
                <div className="flex flex-wrap gap-2">
                  <a href={link} target="_blank" rel="noreferrer">
                    <Button>
                      <Send size={16} /> باز کردن @{BOT}
                      <ExternalLink size={14} />
                    </Button>
                  </a>
                  <Button
                    variant="secondary"
                    onClick={() => {
                      navigator.clipboard?.writeText(`/start ${tg.token}`).catch(() => undefined);
                      toast("دستور اتصال کپی شد");
                    }}
                  >
                    <Copy size={15} /> کپی دستور
                  </Button>
                  <Button
                    variant="ghost"
                    onClick={() => {
                      update((a) => ({ ...a, telegram: { ...a.telegram, linked: true, username: "demo_trader" } }));
                      log({ tone: "brand", title: "تلگرام متصل شد", body: "از این پس هشدارها به تلگرام هم فرستاده می‌شوند." });
                      toast("تلگرام متصل شد");
                    }}
                  >
                    شبیه‌سازی اتصال
                  </Button>
                </div>
                <div className="num rounded-xl bg-surface-2 px-3 py-2 text-xs text-muted" dir="ltr">
                  /start {tg.token}
                </div>
                <p className="text-[11px] text-muted">کد اتصال یکبارمصرف است و فقط ۱۵ دقیقه اعتبار دارد. آن را برای کسی نفرستید.</p>
              </div>
            )}
          </Card>

          <Card title={<span className="flex items-center gap-2"><Bell size={16} /> اعلان‌ها</span>}>
            <div className="divide-y divide-line/60">
              <Pref title="کارت سیگنال" desc="سیگنال‌های قابل اجرا با دقت بالاتر از حد انتخابی" checked={tg.prefs.signals} onChange={(v) => setPref("signals", v)} />
              {tg.prefs.signals && (
                <div className="py-4">
                  <Slider
                    label="حداقل دقت واقعی برای ارسال"
                    value={tg.prefs.minConfidence}
                    onChange={(v) => setPref("minConfidence", v)}
                    min={55}
                    max={90}
                    step={5}
                    display={fmtPct(tg.prefs.minConfidence, 0)}
                  />
                  <p className="mt-2 text-[11px] text-muted">
                    با این حد، الان {faNum(analyses.filter((a) => a.signal.actionable && a.signal.confidence >= tg.prefs.minConfidence).length)} سیگنال از ۲۰۰ کوین واجد ارسال است.
                  </p>
                </div>
              )}
              <Pref title="گزارش معاملات کپی‌ترید" desc="باز شدن، حد سود، حد ضرر و بسته شدن هر پوزیشن" checked={tg.prefs.trades} onChange={(v) => setPref("trades", v)} />
              <Pref title="هشدار ریسک" desc="فعال شدن سقف ضرر روزانه، لغزش قیمت، کمبود Fuel و نزدیکی به لیکوئید" checked={tg.prefs.risk} onChange={(v) => setPref("risk", v)} />
              <Pref title="خلاصه روزانه" desc="سود و زیان روز، کارمزد و وضعیت ربات‌ها ساعت ۲۳:۳۰" checked={tg.prefs.daily} onChange={(v) => setPref("daily", v)} />
            </div>
          </Card>
          <Notice tone="info">
            دکمه «توقف اضطراری» در تلگرام قبل از اجرا تأیید دوم می‌خواهد و نتیجه واقعی (تعداد پوزیشن بسته‌شده یا خطای هر نماد) را از موتور اجرا گزارش می‌دهد.
          </Notice>
        </div>

        {/* پیش‌نمایش تلگرام */}
        <div className="lg:sticky lg:top-20 lg:self-start">
          <div className="mx-auto max-w-[360px] rounded-[2.2rem] border border-line bg-surface p-2.5 shadow-pop">
            <div className="overflow-hidden rounded-[1.8rem] bg-[#0e1621]">
              <div className="flex items-center gap-2.5 bg-[#17212b] px-4 py-3">
                <span className="grid h-9 w-9 place-items-center rounded-full bg-brand text-xs font-extrabold text-brand-ink">QT</span>
                <div className="text-xs">
                  <div className="font-bold text-white">کوانت‌ترید</div>
                  <div className="text-[10px] text-sky-300/80">ربات</div>
                </div>
              </div>
              <div className="space-y-2.5 p-3 text-[12px] leading-6 text-slate-100">
                {sample && (
                  <Bubble>
                    <div className="font-bold">📊 سیگنال هوشمند {sample.coin.symbol}/USDT</div>
                    <div>
                      جهت: {sample.signal.direction === "LONG" ? "🟢 لانگ" : "🔴 شورت"} | نوسان‌گیری
                    </div>
                    <div>
                      امتیاز: <b>{faNum(sample.signal.totalScore, 1)}</b> | دقت واقعی: <b>{fmtPct(sample.signal.confidence, 0)}</b>
                    </div>
                    <div className="my-1 border-t border-white/10" />
                    <div className="num" dir="rtl">🎯 ورود: {fmtPrice(sample.signal.range.entryLow)} تا {fmtPrice(sample.signal.range.entryHigh)}</div>
                    <div className="num">✅ TP1: {fmtPrice(sample.signal.range.tp1)}</div>
                    <div className="num">✅ TP2: {fmtPrice(sample.signal.range.tp2)}</div>
                    <div className="num">✅ TP3: {fmtPrice(sample.signal.range.tp3)}</div>
                    <div className="num">🛑 حد ضرر: {fmtPrice(sample.signal.range.stopLoss)}</div>
                    <div className="mt-2 grid grid-cols-2 gap-1">
                      <span className="rounded-md bg-white/10 py-1 text-center text-[11px]">📈 جزئیات</span>
                      <span className="rounded-md bg-white/10 py-1 text-center text-[11px]">🤖 اجرای خودکار</span>
                    </div>
                  </Bubble>
                )}
                <Bubble>
                  <div className="font-bold">✅ معامله بسته شد — SOL لانگ</div>
                  <div>کپی از آریا سوئینگ • حد سود ۲</div>
                  <div>سود خالص: <b className="text-emerald-300">+۲۴٫۸$</b> (+۱۲٫۴٪)</div>
                  <div className="text-slate-400">کارمزد HWM: ۴٫۹۶$ از Fuel</div>
                </Bubble>
                <Bubble>
                  <div className="font-bold">⚠️ هشدار ریسک</div>
                  <div>زیان امروز به ۸۰٪ سقف ضرر روزانه رسید. با ۱٪ زیان دیگر ربات تا پایان روز متوقف می‌شود.</div>
                  <div className="mt-2 rounded-md bg-rose-500/20 py-1 text-center text-[11px] text-rose-200">🚨 توقف اضطراری (Panic Close)</div>
                </Bubble>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function Bubble({ children }: { children: React.ReactNode }) {
  return <div className="max-w-[92%] rounded-2xl rounded-tr-md bg-[#182533] px-3 py-2 shadow">{children}</div>;
}

function Pref({ title, desc, checked, onChange }: { title: string; desc: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <div className="flex items-center justify-between gap-4 py-3.5">
      <div>
        <div className="text-sm font-semibold">{title}</div>
        <div className="mt-0.5 text-xs text-muted">{desc}</div>
      </div>
      <Switch checked={checked} onChange={onChange} label={title} />
    </div>
  );
}
