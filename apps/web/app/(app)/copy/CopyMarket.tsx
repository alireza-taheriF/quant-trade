"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { BadgeCheck, Bot, Cpu, Users } from "lucide-react";
import { getMasters, EXCHANGES, RISK_LABEL } from "../../../lib/masters";
import { useAnalyses } from "../../../lib/hooks";
import { cx, faNum, fmtCompact, fmtPct } from "../../../lib/format";
import { Badge, Button, Card, PageHeader, Segmented } from "../../../components/ui/primitives";
import { Sparkline } from "../../../components/charts/charts";
import { SubscribeModal } from "../../../components/copy/SubscribeModal";
import { runBacktest } from "../../../lib/engine";
import { scoreSeries } from "../../../lib/market";
import { DEFAULT_WEIGHTS } from "../../../lib/engine";

type Sort = "roi90" | "mdd" | "followers" | "sharpe";

export function CopyMarket() {
  const params = useSearchParams();
  const masters = getMasters();
  const [market, setMarket] = useState<"ALL" | "SPOT" | "FUTURES">("ALL");
  const [sort, setSort] = useState<Sort>("roi90");
  const [autoOpen, setAutoOpen] = useState(false);
  const analyses = useAnalyses("SHORT_TERM");

  useEffect(() => {
    if (params.get("autobot")) setAutoOpen(true);
  }, [params]);

  // عملکرد Auto-Bot پیش‌فرض: میانگین بک‌تست ۲۰ کوین بزرگ روی ۹۰ روز گذشته
  const autoStats = useMemo(() => {
    const top = analyses.slice(0, 20);
    const reps = top.map((a) =>
      runBacktest(a.history.candles.map((c) => c.c), scoreSeries(a.history, DEFAULT_WEIGHTS.SHORT_TERM), { allowShort: true })
    );
    const curve = reps[0].equityCurve.map((_, i) => reps.reduce((s, r) => s + r.equityCurve[i], 0) / reps.length);
    const trades = reps.reduce((s, r) => s + r.totalTrades, 0);
    const wins = reps.reduce((s, r) => s + r.wins, 0);
    const ret = (curve[curve.length - 1] / curve[0] - 1) * 100;
    let peak = curve[0];
    let mdd = 0;
    curve.forEach((v) => {
      peak = Math.max(peak, v);
      mdd = Math.max(mdd, (peak - v) / peak);
    });
    return { curve, ret, winRate: trades ? (wins / trades) * 100 : 0, trades, mdd: mdd * 100 };
  }, [analyses]);

  const list = useMemo(
    () =>
      masters
        .filter((m) => market === "ALL" || m.market === market)
        .sort((a, b) =>
          sort === "mdd"
            ? a.stats.maxDrawdown - b.stats.maxDrawdown
            : sort === "followers"
              ? b.followers - a.followers
              : sort === "sharpe"
                ? b.stats.sharpe - a.stats.sharpe
                : b.stats.roi90 - a.stats.roi90
        ),
    [masters, market, sort]
  );

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="کپی‌ترید دوگانه و غیرحضانتی"
        title="کپی‌ترید"
        subtitle="سیگنال‌های خود سیستم را خودکار اجرا کنید یا معاملات تریدرهای تأییدشده را کپی بگیرید. پول در صرافی خودتان می‌ماند."
      />

      {/* Auto-Bot */}
      <div className="card relative overflow-hidden p-5 sm:p-6">
        <div className="pointer-events-none absolute -left-20 -top-20 h-64 w-64 rounded-full bg-brand/15 blur-3xl" />
        <div className="relative grid items-center gap-6 lg:grid-cols-[1fr_360px]">
          <div>
            <div className="flex items-center gap-2">
              <span className="grid h-11 w-11 place-items-center rounded-2xl bg-brand text-brand-ink">
                <Bot size={22} />
              </span>
              <div>
                <h2 className="text-lg font-extrabold">Auto-Bot سیستم</h2>
                <p className="text-xs text-muted">اجرای خودکار سیگنال‌های موتور ۵لایه یا استراتژی شخصی خودتان</p>
              </div>
            </div>
            <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
              <div>
                <div className="text-[11px] text-muted">بازده بک‌تست ۹۰ روز</div>
                <div className={cx("num mt-1 text-xl font-extrabold", autoStats.ret >= 0 ? "text-long" : "text-short")}>{fmtPct(autoStats.ret, 1, true)}</div>
              </div>
              <div>
                <div className="text-[11px] text-muted">نرخ برد</div>
                <div className="num mt-1 text-xl font-extrabold">{fmtPct(autoStats.winRate, 0)}</div>
              </div>
              <div>
                <div className="text-[11px] text-muted">بیشترین افت</div>
                <div className="num mt-1 text-xl font-extrabold text-short">{fmtPct(-autoStats.mdd, 1)}</div>
              </div>
              <div>
                <div className="text-[11px] text-muted">کارمزد</div>
                <div className="mt-1 text-xl font-extrabold">۱۵٪ <span className="text-xs font-medium text-muted">سود جدید</span></div>
              </div>
            </div>
            <p className="mt-3 text-[11px] text-muted">
              میانگین سبد مساوی ۲۰ کوین بزرگ، {faNum(autoStats.trades)} معامله، با کارمزد و اجرا در کندل بعد. بک‌تست است، نه نتیجه حساب واقعی.
            </p>
            <div className="mt-5 flex flex-wrap gap-2">
              <Button size="lg" onClick={() => setAutoOpen(true)}>
                <Cpu size={18} /> فعال‌سازی Auto-Bot
              </Button>
              <Link href="/studio">
                <Button size="lg" variant="secondary">
                  ساخت استراتژی شخصی
                </Button>
              </Link>
            </div>
          </div>
          <div className="rounded-2xl border border-line bg-surface-2/50 p-3">
            <Sparkline values={autoStats.curve} width={340} height={120} className="w-full" />
          </div>
        </div>
      </div>

      {/* تریدرهای مرجع */}
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-lg font-extrabold">تریدرهای مرجع تأییدشده</h2>
          <p className="mt-1 text-xs text-muted">آمار از fillهای واقعی صرافی با کلید فقط‌خواندنی جمع می‌شود و قابل ویرایش توسط تریدر نیست.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Segmented
            value={market}
            onChange={setMarket}
            options={[
              { value: "ALL", label: "همه" },
              { value: "FUTURES", label: "فیوچرز" },
              { value: "SPOT", label: "اسپات" },
            ]}
          />
          <select className="input h-10 w-auto" value={sort} onChange={(e) => setSort(e.target.value as Sort)} aria-label="مرتب‌سازی">
            <option value="roi90">بیشترین بازده ۹۰ روز</option>
            <option value="mdd">کمترین افت سرمایه</option>
            <option value="sharpe">بهترین نسبت شارپ</option>
            <option value="followers">بیشترین دنبال‌کننده</option>
          </select>
        </div>
      </div>

      <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
        {list.map((m) => {
          const full = m.followers >= m.maxFollowers;
          return (
            <Link key={m.id} href={`/copy/${m.id}`} className="card group block p-4 transition hover:-translate-y-0.5 hover:border-brand/40">
              <div className="flex items-center gap-3">
                <span
                  className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl text-base font-extrabold text-white"
                  style={{ background: `linear-gradient(135deg, hsl(${m.hue} 65% 50%), hsl(${(m.hue + 50) % 360} 60% 36%))` }}
                >
                  {m.name.slice(0, 1)}
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5 font-bold">
                    {m.name}
                    <BadgeCheck size={16} className="text-info" aria-label="تأییدشده" />
                  </div>
                  <div className="num text-[11px] text-muted">
                    @{m.handle} • {EXCHANGES[m.exchange].name} • {m.market === "SPOT" ? "اسپات" : "فیوچرز"}
                  </div>
                </div>
                <Badge tone={m.stats.riskScore <= 2 ? "long" : m.stats.riskScore >= 4 ? "short" : "warn"}>ریسک {RISK_LABEL[m.stats.riskScore]}</Badge>
              </div>
              <div className="mt-4 flex items-end justify-between gap-3">
                <div>
                  <div className="text-[11px] text-muted">بازده ۹۰ روز</div>
                  <div className={cx("num text-2xl font-extrabold", m.stats.roi90 >= 0 ? "text-long" : "text-short")}>{fmtPct(m.stats.roi90, 1, true)}</div>
                </div>
                <Sparkline values={m.equity.slice(-90)} width={140} height={46} />
              </div>
              <div className="mt-4 grid grid-cols-3 gap-2 border-t border-line pt-3 text-center text-[11px]">
                <div>
                  <div className="text-muted">افت حداکثر</div>
                  <div className="num mt-0.5 font-bold text-short">{fmtPct(-m.stats.maxDrawdown, 1)}</div>
                </div>
                <div>
                  <div className="text-muted">نرخ برد</div>
                  <div className="num mt-0.5 font-bold">{fmtPct(m.stats.winRate, 0)}</div>
                </div>
                <div>
                  <div className="text-muted">سرمایه کپی</div>
                  <div className="num mt-0.5 font-bold">{fmtCompact(m.aumUsd)}$</div>
                </div>
              </div>
              <div className="mt-3 flex items-center justify-between text-[11px]">
                <span className="flex items-center gap-1 text-muted">
                  <Users size={13} /> {faNum(m.followers)} / {faNum(m.maxFollowers)}
                </span>
                <span className={cx("font-bold", full ? "text-muted" : "text-brand group-hover:underline")}>{full ? "ظرفیت تکمیل" : "مشاهده و کپی ←"}</span>
              </div>
            </Link>
          );
        })}
      </div>

      <Card title="تریدر حرفه‌ای هستید؟" subtitle="با اتصال کلید فقط‌خواندنی و ۹۰ روز سابقه قابل بررسی، تریدر مرجع شوید و ۱۴٪ سود جدید دنبال‌کننده‌ها را دریافت کنید.">
        <div className="flex flex-wrap gap-2 text-xs text-muted">
          <span className="chip">حداقل ۹۰ روز سابقه</span>
          <span className="chip">احراز هویت</span>
          <span className="chip">افت حداکثر زیر ۴۰٪</span>
          <span className="chip">تسویه هفتگی سهم ۱۴٪</span>
        </div>
      </Card>

      <SubscribeModal open={autoOpen} onClose={() => setAutoOpen(false)} strategyId={params.get("strategy") ?? undefined} />
    </div>
  );
}
