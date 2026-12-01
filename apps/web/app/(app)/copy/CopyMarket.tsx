"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { BadgeCheck, Users } from "lucide-react";
import { getMasters, EXCHANGES, RISK_LABEL } from "../../../lib/masters";
import { cx, faNum, fmtCompact, fmtPct } from "../../../lib/format";
import { Badge, Button, Card, PageHeader, Segmented } from "../../../components/ui/primitives";
import { Sparkline } from "../../../components/charts/charts";
import { SubscribeModal } from "../../../components/copy/SubscribeModal";
import { TrendBotCard } from "../../../components/copy/TrendBotCard";

type Sort = "roi90" | "mdd" | "followers" | "sharpe";

export function CopyMarket() {
  const params = useSearchParams();
  const masters = getMasters();
  const [market, setMarket] = useState<"ALL" | "SPOT" | "FUTURES">("ALL");
  const [sort, setSort] = useState<Sort>("roi90");
  const [autoOpen, setAutoOpen] = useState(false);

  useEffect(() => {
    if (params.get("autobot")) setAutoOpen(true);
  }, [params]);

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

      <TrendBotCard onActivate={() => setAutoOpen(true)} />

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
