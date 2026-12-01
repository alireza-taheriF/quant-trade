"use client";

import Link from "next/link";
import { AlertTriangle, Cpu, LineChart as LineIcon } from "lucide-react";
import data from "../../lib/trendbot.json";
import { cx, faNum, fmtPct, fmtUsd } from "../../lib/format";
import { Badge, Button, InfoTip, Notice } from "../ui/primitives";
import { LineChart } from "../charts/charts";

/** ربات روند BTC/ETH با نتیجه بک‌تست واقعی (همان کد موتور روی داده Binance). */
export function TrendBotCard({ onActivate }: { onActivate: () => void }) {
  const worst = data.years.reduce((m, y) => (y.final < m.final ? y : m), data.years[0]);
  const labels = data.curve.dates.map((d) => new Intl.DateTimeFormat("fa-IR-u-ca-persian", { year: "numeric", month: "short" }).format(new Date(d)));
  return (
    <div className="card relative overflow-hidden p-5 sm:p-6">
      <div className="pointer-events-none absolute -left-20 -top-20 h-64 w-64 rounded-full bg-brand/15 blur-3xl" />
      <div className="relative">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-center gap-2">
            <span className="grid h-11 w-11 place-items-center rounded-2xl bg-brand text-brand-ink">
              <LineIcon size={22} />
            </span>
            <div>
              <h2 className="flex items-center gap-2 text-lg font-extrabold">
                {data.name} <Badge tone="brand">پیشنهادی</Badge>
              </h2>
              <p className="text-xs text-muted">
                روند BTC و ETH با چهار بازه {data.rule.lookbacks.map((l) => faNum(l)).join("، ")} روزه، لانگ و شورت، هدف نوسان {fmtPct(data.rule.target_vol * 100, 0)}، سقف اهرم {faNum(data.rule.max_leverage)}x
              </p>
            </div>
          </div>
          <div className="text-left">
            <div className="text-[11px] text-muted">۱۰٬۰۰۰$ از ابتدای ۲۰۲۱</div>
            <div className="num text-2xl font-extrabold text-long">{fmtUsd(data.compounded.final, 0)}</div>
            <div className="text-[11px] text-muted">نگهداری BTC: {fmtUsd(data.compounded.btc_hold_final, 0)}</div>
          </div>
        </div>

        <div className="mt-5 overflow-x-auto">
          <table className="w-full min-w-[520px] text-center text-xs">
            <thead className="text-[11px] text-muted">
              <tr>
                <th className="py-1.5 text-right font-semibold">هر سال از ۱۰٬۰۰۰$</th>
                {data.years.map((y) => (
                  <th key={y.year} className="py-1.5 font-semibold">
                    {faNum(y.year).replace(/٬/g, "")}
                    {y.partial && <span className="text-[9px]"> (تا آبان)</span>}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="num">
              <tr className="border-t border-line">
                <td className="py-2 text-right font-semibold">ربات روند</td>
                {data.years.map((y) => (
                  <td key={y.year} className={cx("py-2 font-bold", y.final >= 10_000 ? "text-long" : "text-short", y.year === worst.year && "underline decoration-dotted")}>
                    {fmtUsd(y.final, 0)}
                  </td>
                ))}
              </tr>
              <tr className="border-t border-line/60 text-muted">
                <td className="py-2 text-right">بیشترین افت در سال</td>
                {data.years.map((y) => (
                  <td key={y.year} className="py-2 text-short">
                    {fmtPct(y.max_dd_pct, 0)}
                  </td>
                ))}
              </tr>
              <tr className="border-t border-line/60 text-muted">
                <td className="py-2 text-right">نگهداری BTC</td>
                {data.years.map((y) => (
                  <td key={y.year} className="py-2">
                    {fmtUsd(y.btc_hold_final, 0)}
                  </td>
                ))}
              </tr>
            </tbody>
          </table>
        </div>

        <div className="mt-4">
          <LineChart
            height={200}
            labels={labels}
            baseline={10_000}
            format={(v) => fmtUsd(v, 0)}
            series={[
              { name: "ربات روند", values: data.curve.bot, color: "rgb(var(--brand))", area: true },
              { name: "نگهداری BTC", values: data.curve.btc, color: "rgb(var(--muted))", dashed: true },
            ]}
          />
        </div>

        <Notice tone="warn" icon={<AlertTriangle size={15} />} className="mt-4">
          هر سال در بک‌تست مثبت بود (بدترین: {faNum(worst.year).replace(/٬/g, "")} با {fmtUsd(worst.final, 0)})، ولی در طول سال تا {fmtPct(Math.min(...data.years.map((y) => y.max_dd_pct)), 0)} افت داشت. این بک‌تست روی داده گذشته است؛ قاعده بعد از دیدن همین سال‌ها انتخاب شده و تضمین آینده نیست.
          <InfoTip text={`${data.costs}. داده: ${data.data}. اهرم میانه ${faNum(data.leverage.median, 2)}x، صدک ۹۵ ${faNum(data.leverage.p95, 2)}x.`} />
        </Notice>

        <div className="mt-5 flex flex-wrap gap-2">
          <Button size="lg" onClick={onActivate}>
            <Cpu size={18} /> فعال‌سازی ربات روند
          </Button>
          <Link href="/signals">
            <Button size="lg" variant="secondary">
              سیگنال‌های تک‌کوین
            </Button>
          </Link>
        </div>
      </div>
    </div>
  );
}
