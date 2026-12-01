"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { ArrowRight, BadgeCheck, CalendarDays, Copy, ShieldCheck, Users } from "lucide-react";
import { EXCHANGES, getMaster, RISK_LABEL } from "../../../../lib/masters";
import { FEE_RATES } from "../../../../lib/fees";
import { useStore } from "../../../../lib/store";
import { cx, faNum, fmtCompact, fmtPct, fmtUsd } from "../../../../lib/format";
import { Badge, Button, Card, DirectionBadge, Empty, KV, Segmented, Stat } from "../../../../components/ui/primitives";
import { LineChart } from "../../../../components/charts/charts";
import { SubscribeModal } from "../../../../components/copy/SubscribeModal";
import { CoinIcon } from "../../../../components/ui/CoinIcon";

export function MasterProfile({ id }: { id: string }) {
  const m = getMaster(id);
  const { account } = useStore();
  const [open, setOpen] = useState(false);
  const [range, setRange] = useState<"30" | "90" | "180">("90");

  const curve = useMemo(() => {
    if (!m) return [];
    const slice = m.equity.slice(-Number(range) - 1);
    return slice.map((v) => (v / slice[0] - 1) * 100);
  }, [m, range]);

  const labels = useMemo(() => {
    const now = Date.now();
    return curve.map((_, i) => {
      const d = new Date(now - (curve.length - 1 - i) * 86400_000);
      return new Intl.DateTimeFormat("fa-IR-u-ca-persian", { month: "short", day: "numeric" }).format(d);
    });
  }, [curve]);

  const monthly = useMemo(() => {
    if (!m) return [];
    const out: number[] = [];
    for (let i = m.equity.length - 1; i - 30 >= 0 && out.length < 6; i -= 30) out.unshift((m.equity[i] / m.equity[i - 30] - 1) * 100);
    return out;
  }, [m]);

  if (!m) return <Empty icon={<Users />} title="تریدر پیدا نشد" action={<Link href="/copy"><Button>بازگشت</Button></Link>} />;

  const already = account.subs.some((s) => s.masterId === m.id && s.status !== "STOPPED");
  const full = m.followers >= m.maxFollowers;
  const roiNow = curve[curve.length - 1] ?? 0;

  return (
    <div className="space-y-4">
      <Link href="/copy" className="inline-flex items-center gap-1 text-xs text-muted hover:text-ink">
        <ArrowRight size={14} /> کپی‌ترید
      </Link>

      <div className="card flex flex-wrap items-center gap-4 p-5">
        <span
          className="grid h-16 w-16 shrink-0 place-items-center rounded-3xl text-2xl font-extrabold text-white"
          style={{ background: `linear-gradient(135deg, hsl(${m.hue} 65% 50%), hsl(${(m.hue + 50) % 360} 60% 36%))` }}
        >
          {m.name.slice(0, 1)}
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-xl font-extrabold">{m.name}</h1>
            <Badge tone="info">
              <BadgeCheck size={13} /> تأییدشده
            </Badge>
            <Badge tone={m.stats.riskScore <= 2 ? "long" : m.stats.riskScore >= 4 ? "short" : "warn"}>ریسک {RISK_LABEL[m.stats.riskScore]}</Badge>
          </div>
          <p className="mt-1.5 max-w-2xl text-sm leading-7 text-muted">{m.bio}</p>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {m.style.map((s) => (
              <span key={s} className="chip">
                {s}
              </span>
            ))}
          </div>
        </div>
        <div className="flex flex-col items-stretch gap-2">
          <Button size="lg" disabled={full || already} onClick={() => setOpen(true)}>
            <Copy size={18} /> {already ? "در حال کپی" : full ? "ظرفیت تکمیل" : "کپی این تریدر"}
          </Button>
          <span className="text-center text-[11px] text-muted">
            حداقل سرمایه {fmtUsd(m.minCopyUsd, 0)} • {faNum(m.followers)}/{faNum(m.maxFollowers)} نفر
          </span>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 md:grid-cols-4 xl:grid-cols-8">
        <Stat label="۳۰ روز" value={<span className="num">{fmtPct(m.stats.roi30, 1, true)}</span>} tone={m.stats.roi30 >= 0 ? "long" : "short"} />
        <Stat label="۹۰ روز" value={<span className="num">{fmtPct(m.stats.roi90, 1, true)}</span>} tone={m.stats.roi90 >= 0 ? "long" : "short"} />
        <Stat label="۱۸۰ روز" value={<span className="num">{fmtPct(m.stats.roi180, 1, true)}</span>} tone={m.stats.roi180 >= 0 ? "long" : "short"} />
        <Stat label="افت حداکثر" value={<span className="num">{fmtPct(-m.stats.maxDrawdown, 1)}</span>} tone="short" />
        <Stat label="نرخ برد" value={<span className="num">{fmtPct(m.stats.winRate, 0)}</span>} />
        <Stat label="Profit Factor" value={<span className="num">{faNum(m.stats.profitFactor, 2)}</span>} />
        <Stat label="شارپ سالانه" value={<span className="num">{faNum(m.stats.sharpe, 2)}</span>} hint="میانگین بازده روزانه تقسیم بر انحراف معیار، سالانه‌شده. بالای ۱ خوب، بالای ۲ عالی." />
        <Stat label="معاملات" value={<span className="num">{faNum(m.stats.tradesCount)}</span>} sub={`میانگین ${faNum(m.stats.avgHoldHours, 0)} ساعت`} />
      </div>

      <div className="grid gap-4 xl:grid-cols-[1fr_340px]">
        <Card
          title="منحنی بازده"
          subtitle="بازده تجمعی بعد از کارمزد صرافی"
          action={
            <Segmented
              size="sm"
              value={range}
              onChange={setRange}
              options={[
                { value: "30", label: "۳۰ر" },
                { value: "90", label: "۹۰ر" },
                { value: "180", label: "۱۸۰ر" },
              ]}
            />
          }
        >
          <LineChart
            height={260}
            labels={labels}
            baseline={0}
            format={(v) => fmtPct(v, 1, true)}
            series={[{ name: "بازده", values: curve, color: roiNow >= 0 ? "rgb(var(--long))" : "rgb(var(--short))", area: true }]}
          />
          <div className="mt-4">
            <div className="mb-2 text-xs font-semibold text-muted">بازده ماهانه</div>
            <div className="grid grid-cols-6 gap-1.5">
              {monthly.map((v, i) => (
                <div key={i} className={cx("rounded-lg p-2 text-center", v >= 0 ? "bg-long/10" : "bg-short/10")}>
                  <div className="text-[10px] text-muted">{faNum(monthly.length - i)} ماه پیش</div>
                  <div className={cx("num mt-0.5 text-xs font-bold", v >= 0 ? "text-long" : "text-short")}>{fmtPct(v, 1, true)}</div>
                </div>
              ))}
            </div>
          </div>
        </Card>

        <div className="space-y-4">
          <Card title="مشخصات">
            <div className="divide-y divide-line/60">
              <KV k="صرافی" v={EXCHANGES[m.exchange].name} />
              <KV k="بازار" v={m.market === "SPOT" ? "اسپات" : "فیوچرز دائمی"} />
              <KV k="اهرم میانگین / سقف" v={<span className="num">{faNum(m.avgLeverage)}x / {faNum(m.maxLeverage)}x</span>} />
              <KV k="سرمایه کپی‌شده" v={<span className="num">{fmtCompact(m.aumUsd)}$</span>} />
              <KV k="سود دنبال‌کننده‌ها (۹۰ر)" v={<span className="num text-long">{fmtCompact(m.stats.followerPnlUsd)}$</span>} />
              <KV k={<span className="flex items-center gap-1"><CalendarDays size={13} /> سابقه</span>} v={`${faNum(m.joinedDays)} روز`} />
            </div>
          </Card>
          <Card title={<span className="flex items-center gap-2"><ShieldCheck size={16} className="text-brand" /> کارمزد شفاف</span>}>
            <div className="text-xs leading-6 text-muted">
              فقط از <b className="text-ink">سود خالص جدید</b> شما بالای سقف تاریخی:
              <div className="mt-3 flex h-3 overflow-hidden rounded-full" dir="ltr">
                <div className="bg-info" style={{ width: "70%" }} />
                <div className="bg-brand" style={{ width: "30%" }} />
              </div>
              <div className="mt-2 flex justify-between">
                <span>
                  سهم تریدر <b className="text-ink">{fmtPct(FEE_RATES.MASTER.master * 100, 0)}</b>
                </span>
                <span>
                  سهم پلتفرم <b className="text-ink">{fmtPct(FEE_RATES.MASTER.platform * 100, 0)}</b>
                </span>
              </div>
              <p className="mt-3">مثال: ۱۰۰$ سود جدید ← ۲۰$ کارمزد (۱۴$ تریدر + ۶$ پلتفرم). اگر بعدش ضرر کنید، تا جبران آن کارمزدی نمی‌دهید.</p>
            </div>
          </Card>
        </div>
      </div>

      <Card title="معاملات اخیر" pad={false}>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[560px] text-sm">
            <thead className="border-y border-line bg-surface-2/60 text-[11px] text-muted">
              <tr>
                <th className="px-4 py-2.5 text-right font-semibold">نماد</th>
                <th className="px-3 py-2.5 text-right font-semibold">جهت</th>
                <th className="px-3 py-2.5 text-right font-semibold">اهرم</th>
                <th className="px-3 py-2.5 text-right font-semibold">مدت</th>
                <th className="px-3 py-2.5 text-right font-semibold">زمان</th>
                <th className="px-4 py-2.5 text-left font-semibold">سود/زیان</th>
              </tr>
            </thead>
            <tbody>
              {[...m.trades]
                .sort((a, b) => a.daysAgo - b.daysAgo)
                .slice(0, 15)
                .map((t, i) => (
                  <tr key={i} className="border-b border-line/50 last:border-0">
                    <td className="px-4 py-2.5">
                      <span className="flex items-center gap-2 font-semibold">
                        <CoinIcon symbol={t.symbol} size={22} />
                        {t.symbol}
                      </span>
                    </td>
                    <td className="px-3">
                      <DirectionBadge d={t.side} />
                    </td>
                    <td className="num px-3">{faNum(t.leverage)}x</td>
                    <td className="px-3 text-xs text-muted">{t.holdHours < 1 ? `${faNum(Math.round(t.holdHours * 60))} دقیقه` : `${faNum(t.holdHours, 0)} ساعت`}</td>
                    <td className="px-3 text-xs text-muted">{t.daysAgo === 0 ? "امروز" : `${faNum(t.daysAgo)} روز پیش`}</td>
                    <td className={cx("num px-4 text-left font-bold", t.pnlPct >= 0 ? "text-long" : "text-short")}>{fmtPct(t.pnlPct, 2, true)}</td>
                  </tr>
                ))}
            </tbody>
          </table>
        </div>
      </Card>

      <SubscribeModal open={open} onClose={() => setOpen(false)} master={m} />
    </div>
  );
}
