"use client";

import { AlertTriangle, CheckCircle2, Hourglass } from "lucide-react";
import status from "../../../lib/paper-status.json";
import { cx, faNum, fmtPct, fmtPrice, fmtUsd } from "../../../lib/format";
import { Badge, Card, Notice, PageHeader, Stat } from "../../../components/ui/primitives";
import { LineChart } from "../../../components/charts/charts";

/** نتیجه معامله کاغذی روزانه ربات روند؛ فایل را اسکریپت روزانه services/paper/run_daily.py می‌نویسد. */
export function Paper() {
  const g = status.gate;
  const t = status.today;
  const ready = g.status === "READY_FOR_REVIEW";
  const ret = (status.equity / status.initial - 1) * 100;
  const hold = (status.btc_hold / status.initial - 1) * 100;
  const days = status.days as Array<{ date: string; pnl_pct: number; equity: number; btc_hold: number; flat: boolean; backfilled: boolean }>;
  const labels = ["شروع", ...days.map((d) => d.date)];

  return (
    <div className="space-y-4">
      <PageHeader
        eyebrow="آزمون زنده بدون پول واقعی"
        title="معامله کاغذی روزانه"
        subtitle={`هر روز ربات روند با قیمت‌های همان روز تصمیم می‌گیرد و نتیجه روز بعد ثبت می‌شود. شروع: ${status.started ?? "—"} • آخرین به‌روزرسانی: ${status.as_of.slice(0, 16).replace("T", " ")} UTC`}
      />

      <div className={cx("card flex flex-wrap items-center gap-4 p-5", ready && "border-long/50")}>
        <span className={cx("grid h-12 w-12 place-items-center rounded-2xl", ready ? "bg-long/10 text-long" : "bg-warn/10 text-warn")}>
          {ready ? <CheckCircle2 size={24} /> : <Hourglass size={24} />}
        </span>
        <div className="min-w-0 flex-1">
          <div className="text-lg font-extrabold">{ready ? "شرط بررسی پول واقعی برقرار شد" : "هنوز در حال جمع‌آوری نتیجه"}</div>
          <p className="mt-1 text-sm leading-7 text-muted">
            شرط: {faNum(g.required_streak)} روز متوالی با سود مثبت. الان رشته: <b className="num text-ink">{faNum(g.streak)}</b> روز. {ready ? "تصمیم نهایی با شماست؛ سیستم خودش هیچ سفارش واقعی نمی‌فرستد." : ""}
          </p>
          <div className="mt-3 flex gap-1.5" dir="ltr">
            {Array.from({ length: g.required_streak }).map((_, i) => (
              <span key={i} className={cx("h-2.5 flex-1 rounded-full", i < g.streak ? "bg-long" : "bg-line")} />
            ))}
          </div>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="سرمایه کاغذی" value={<span className="num">{fmtUsd(status.equity, 0)}</span>} tone={ret >= 0 ? "long" : "short"} sub={`از ${fmtUsd(status.initial, 0)} (${fmtPct(ret, 2, true)})`} />
        <Stat label="نگهداری BTC در همین مدت" value={<span className="num">{fmtUsd(status.btc_hold, 0)}</span>} sub={fmtPct(hold, 2, true)} />
        <Stat label="روز مثبت" value={<span className="num">{faNum(g.positive_days)} از {faNum(g.live_days)}</span>} />
        <Stat label="بیشترین افت" value={<span className="num">{fmtPct(g.max_dd_pct, 1)}</span>} tone="short" />
      </div>

      {t && (
        <Card title={`وزن‌های امروز (${t.date})`} subtitle="منفی یعنی شورت فیوچرز. وزن، کسری از سرمایه است.">
          <div className="grid gap-3 sm:grid-cols-2">
            {([["BTC", t.btc_w, t.btc_signal, t.btc_price], ["ETH", t.eth_w, t.eth_signal, t.eth_price]] as const).map(([sym, w, sig, px]) => (
              <div key={sym} className="flex items-center justify-between rounded-xl border border-line bg-surface-2/50 p-3">
                <div>
                  <div className="flex items-center gap-2 font-bold">
                    {sym} <Badge tone={w > 0 ? "long" : w < 0 ? "short" : "muted"}>{w > 0 ? "لانگ" : w < 0 ? "شورت" : "بدون پوزیشن"}</Badge>
                  </div>
                  <div className="num text-[11px] text-muted">قیمت اجرا {fmtPrice(px)}$ • سیگنال روند {faNum(sig, 2)}</div>
                </div>
                <div className="num text-lg font-extrabold">{fmtPct(w * 100, 1, true)}</div>
              </div>
            ))}
          </div>
        </Card>
      )}

      {days.length > 1 && (
        <Card title="منحنی سرمایه" subtitle="ربات روند در برابر نگهداری ساده BTC، بعد از کارمزد، لغزش و فاندینگ.">
          <LineChart
            height={220}
            labels={labels}
            baseline={status.initial}
            format={(v) => fmtUsd(v, 0)}
            series={[
              { name: "ربات روند", values: [status.initial, ...days.map((d) => d.equity)], color: "rgb(var(--brand))", area: true },
              { name: "نگهداری BTC", values: [status.initial, ...days.map((d) => d.btc_hold)], color: "rgb(var(--muted))", dashed: true },
            ]}
          />
        </Card>
      )}

      <Card title="روزها" pad={false}>
        {days.length === 0 ? (
          <p className="p-5 pt-0 text-sm text-muted">اولین روز تسویه فردا بعد از ساعت ۰۴:۰۰ UTC ثبت می‌شود (تصمیم امروز با قیمت فردا ۰۴:۰۰ سنجیده می‌شود).</p>
        ) : (
          <div className="divide-y divide-line/60">
            {[...days].reverse().slice(0, 30).map((d) => (
              <div key={d.date} className="flex items-center justify-between px-4 py-2.5 text-sm sm:px-5">
                <span className="num">{d.date}</span>
                <span className="flex items-center gap-3">
                  {d.flat && <Badge>بدون پوزیشن</Badge>}
                  {d.backfilled && <Badge tone="warn">عقب‌افتاده؛ در شرط حساب نمی‌شود</Badge>}
                  <b className={cx("num", d.pnl_pct > 0 ? "text-long" : d.pnl_pct < 0 ? "text-short" : "text-muted")}>{fmtPct(d.pnl_pct, 2, true)}</b>
                  <span className="num w-24 text-left text-muted">{fmtUsd(d.equity, 0)}</span>
                </span>
              </div>
            ))}
          </div>
        )}
      </Card>

      {g.warnings.length > 0 && (
        <Notice tone="warn" icon={<AlertTriangle size={15} />}>
          <ul className="space-y-1">
            {g.warnings.map((w) => (
              <li key={w}>{w}</li>
            ))}
          </ul>
        </Notice>
      )}
      <p className="text-[11px] leading-5 text-muted">
        فاندینگ شورت‌ها دریافت نمی‌شود (محافظه‌کارانه) و فاندینگ لانگ اهرمی ۰٫۰۱٪ هر ۸ ساعت فرض شده. قیمت‌ها از CoinGecko (00:00 و 04:00 UTC).
      </p>
    </div>
  );
}
