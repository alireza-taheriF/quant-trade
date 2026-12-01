"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { AlertTriangle, CheckCircle2, Clock, Info, Target, Wallet, XCircle } from "lucide-react";
import data from "../../../lib/planner.json";
import { cx, faNum, fmtDate, fmtPct, fmtPrice, fmtUsd } from "../../../lib/format";
import { Badge, Button, Card, InfoTip, Notice, NumberField, PageHeader, Segmented } from "../../../components/ui/primitives";
import { CoinIcon } from "../../../components/ui/CoinIcon";

type H = "7" | "30" | "90";
const H_FA: Record<H, string> = { "7": "۷ روز", "30": "۳۰ روز", "90": "۹۰ روز" };
const QUANT_FA: Record<string, string> = { p5: "۵٪", p10: "۱۰٪", p25: "۲۵٪", p50: "۵۰٪ (میانه)", p75: "۷۵٪", p90: "۹۰٪", p95: "۹۵٪" };

export function Planner() {
  const [capital, setCapital] = useState("10000");
  const [h, setH] = useState<H>("30");
  const cap = Math.max(0, Number(capital) || 0);
  const hz = (data.horizons as Record<H, (typeof data.horizons)["30"]>)[h];
  const a = data.allocation;
  const test = data.test_2024_2025;
  const fc = (test.trend_forecast as unknown as Record<string, Record<string, number>>)[`${h}d`];

  const legs = useMemo(
    () => [
      { sym: "BTC", w: a.btc_weight, sig: a.btc_signal, price: data.prices.BTC },
      { sym: "ETH", w: a.eth_weight, sig: a.eth_signal, price: data.prices.ETH },
    ],
    [a]
  );
  const cash = Math.max(0, 1 - legs.reduce((s, l) => s + Math.max(0, l.w), 0));
  const q = hz.quantiles as Record<string, number>;
  const lo = q.p5;
  const hi = q.p95;
  const pos = (v: number) => ((v - lo) / (hi - lo)) * 100;

  return (
    <div className="space-y-4">
      <PageHeader
        eyebrow="برنامه سرمایه"
        title="با این سرمایه چه کنم و چه انتظاری داشته باشم؟"
        subtitle={`بر پایه ربات روند BTC/ETH و توزیع واقعی نتیجه‌اش در ${faNum(hz.n_windows)} پنجره تاریخی (${fmtDate(data.history_window[0])} تا ${fmtDate(data.history_window[1])}). آخرین داده: ${fmtDate(data.as_of)}.`}
      />

      <div className="card flex flex-wrap items-end gap-4 p-4 sm:p-5">
        <div className="w-48">
          <NumberField label="سرمایه" value={capital} onChange={setCapital} suffix="USDT" min={0} />
        </div>
        <div>
          <label className="label">افق</label>
          <Segmented value={h} onChange={setH} options={(["7", "30", "90"] as H[]).map((x) => ({ value: x, label: H_FA[x] }))} />
        </div>
      </div>

      <div className="grid gap-4 xl:grid-cols-[1fr_1fr]">
        <Card title={<span className="flex items-center gap-2"><Wallet size={17} className="text-brand" /> تقسیم سرمایه امروز</span>} subtitle="هر روز با قیمت بسته شدن روزانه دوباره حساب می‌شود.">
          <div className="space-y-2.5">
            {legs.map((l) => (
              <div key={l.sym} className="flex items-center gap-3 rounded-xl border border-line bg-surface-2/50 p-3">
                <CoinIcon symbol={l.sym} size={36} />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2 font-bold">
                    {l.sym}
                    <Badge tone={l.w > 0 ? "long" : l.w < 0 ? "short" : "muted"}>{l.w > 0 ? "خرید (لانگ)" : l.w < 0 ? "فروش (شورت فیوچرز)" : "بدون پوزیشن"}</Badge>
                  </div>
                  <div className="num text-[11px] text-muted">
                    قیمت {fmtPrice(l.price)}$ • سیگنال روند {faNum(l.sig, 2)}
                    <InfoTip text="میانگین چهار سیگنال: قیمت بالای میانگین ۵۰، ۱۰۰، ۱۵۰ و ۲۰۰ روزه (+۱) یا پایین آن (−۱). ۰ یعنی بازه‌ها هم‌نظر نیستند." />
                  </div>
                </div>
                <div className="text-left">
                  <div className="num text-lg font-extrabold">{fmtUsd(Math.abs(l.w) * cap, 0)}</div>
                  <div className="num text-[11px] text-muted">{fmtPct(Math.abs(l.w) * 100, 1)} سرمایه</div>
                </div>
              </div>
            ))}
            <div className="flex items-center gap-3 rounded-xl border border-dashed border-line p-3">
              <span className="grid h-9 w-9 place-items-center rounded-full bg-surface-2 text-xs font-bold text-muted">USDT</span>
              <div className="flex-1 text-sm font-semibold">نقد (منتظر روند واضح)</div>
              <div className="text-left">
                <div className="num text-lg font-extrabold">{fmtUsd(cash * cap, 0)}</div>
                <div className="num text-[11px] text-muted">{fmtPct(cash * 100, 1)}</div>
              </div>
            </div>
          </div>
          <p className="mt-3 text-[11px] leading-5 text-muted">
            اندازه پوزیشن طوری است که نوسان سالانه سبد حدود {fmtPct(a.target_vol * 100, 0)} بماند؛ اهرم کل هیچ‌وقت از {faNum(a.max_leverage)}x بیشتر نمی‌شود.
          </p>
        </Card>

        <Card title={<span className="flex items-center gap-2"><Target size={17} className="text-brand" /> سرمایه شما بعد از {H_FA[h]}</span>} subtitle="از توزیع واقعی بازده ربات در همه پنجره‌های تاریخی همین طول؛ بعد از کارمزد و فاندینگ.">
          <div className="relative mt-2 h-10" dir="ltr">
            <div className="absolute inset-y-3 rounded-full bg-gradient-to-r from-short/40 via-muted/20 to-long/40" style={{ left: 0, right: 0 }} />
            <div className="absolute inset-y-2 rounded-full border-2 border-brand/70" style={{ left: `${pos(q.p10)}%`, right: `${100 - pos(q.p90)}%` }} title="۸۰٪ نتیجه‌ها" />
            <div className="absolute inset-y-0 w-0.5 bg-ink" style={{ left: `${pos(q.p50)}%` }} />
            <div className="absolute inset-y-1 w-px bg-ink/40" style={{ left: `${pos(0)}%` }} />
          </div>
          <div className="mt-1 flex justify-between text-[10px] text-muted" dir="ltr">
            <span>{fmtUsd(cap * (1 + lo), 0)}</span>
            <span>{fmtUsd(cap * (1 + hi), 0)}</span>
          </div>
          <table className="mt-4 w-full text-xs">
            <tbody>
              {Object.entries(q).map(([k, v]) => (
                <tr key={k} className={cx("border-b border-line/50 last:border-0", k === "p50" && "font-bold")}>
                  <td className="py-1.5 text-muted">{k === "p50" ? "نتیجه میانه (نیمی بالاتر، نیمی پایین‌تر)" : `با احتمال ${QUANT_FA[k]} کمتر از`}</td>
                  <td className="num py-1.5 text-left">{fmtUsd(cap * (1 + v), 0)}</td>
                  <td className={cx("num w-16 py-1.5 text-left", v >= 0 ? "text-long" : "text-short")}>{fmtPct(v * 100, 1, true)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <div className="mt-3 rounded-xl bg-surface-2 p-3 text-xs">
            احتمال اینکه در پایان {H_FA[h]} زیان داشته باشید: <b className="num text-short">{fmtPct(hz.p_loss * 100, 0)}</b>
          </div>
        </Card>
      </div>

      <Card title={<span className="flex items-center gap-2"><Clock size={17} className="text-brand" /> رسیدن به سود مشخص در {H_FA[h]}</span>} subtitle="احتمال اینکه سرمایه در طول افق دست‌کم یک بار به این سود برسد، و معمولاً چند روز طول کشیده است.">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {hz.targets.map((t) => (
            <div key={t.gain} className="rounded-2xl border border-line bg-surface-2/50 p-4">
              <div className="text-xs text-muted">رسیدن به {fmtUsd(cap * (1 + t.gain), 0)}</div>
              <div className="num mt-1 text-2xl font-extrabold">{fmtPct(t.prob * 100, 0)}</div>
              <div className="mt-1 text-[11px] text-muted">
                سود {fmtPct(t.gain * 100, 0, true)}
                {t.median_days !== null && t.prob > 0.01 && <> • معمولاً در {faNum(t.median_days)} روز</>}
              </div>
            </div>
          ))}
        </div>
      </Card>

      <Card title="آیا این پیش‌بینی‌ها راست بودند؟" subtitle="همین روش فقط با داده تا پایان ۲۰۲۳ ساخته شد و روی ۲۰۲۴–۲۰۲۵ (که ندیده بود) سنجیده شد.">
        <div className="grid gap-4 lg:grid-cols-2">
          <div className="space-y-2 text-xs">
            <div className="flex items-center gap-2 text-sm font-bold text-long">
              <CheckCircle2 size={17} /> پیش‌بینی سرمایه ربات روند ({H_FA[h]})
            </div>
            <Row k="احتمال رسیدن به +۵٪" a={fc.pred_reach_5} b={fc.real_reach_5} />
            <Row k="احتمال رسیدن به +۱۰٪" a={fc.pred_reach_10} b={fc.real_reach_10} />
            <Row k="احتمال رسیدن به +۲۰٪" a={fc.pred_reach_20} b={fc.real_reach_20} />
            <Row k="احتمال زیان در پایان افق" a={fc.pred_p_loss} b={fc.real_p_loss} />
            <Row k="سهم نتیجه‌ها داخل بازه ۱۰ تا ۹۰٪ (باید ۸۰٪ باشد)" a={0.8} b={fc.coverage_10_90} />
            <p className="pt-1 leading-5 text-muted">
              ربات روند با تنظیماتی که فقط با داده تا ۲۰۲۳ انتخاب می‌شد: ۲۰۲۴ از ۱۰٬۰۰۰ به {fmtUsd(test.trend_frozen_2023_years["2024"], 0)}، ۲۰۲۵ به {fmtUsd(test.trend_frozen_2023_years["2025"], 0)}.
            </p>
          </div>
          <div className="space-y-2 text-xs">
            <div className="flex items-center gap-2 text-sm font-bold text-short">
              <XCircle size={17} /> انتخاب تک‌کوین از ۲۰۰ کوین — رد شد
            </div>
            <p className="leading-6 text-muted">
              مدلی که از بین کوین‌ها انتخاب می‌کرد، چقدر در هرکدام بگذاریم و احتمال رسیدن به حد سود را می‌گفت، با داده تا ۲۰۲۳ ساخته و روی ۲۰۲۴–۲۰۲۵ آزموده شد:
            </p>
            {(["H1", "H3", "H7"] as const).map((k, i) => (
              <div key={k} className="flex items-center justify-between rounded-lg bg-surface-2 px-3 py-1.5">
                <span>افق {["۱ روز", "۳ روز", "۷ روز"][i]}</span>
                <span className="num">
                  ۲۰۲۴: <b className="text-short">{fmtUsd(test.coin_planner[k]["2024"], 0)}</b> • ۲۰۲۵: <b className="text-short">{fmtUsd(test.coin_planner[k]["2025"], 0)}</b>
                </span>
              </div>
            ))}
            <p className="leading-6 text-muted">
              مدل احتمال برد را حدود {fmtPct(test.coin_planner_pred_vs_real_win.H3[0] * 100, 0)} می‌گفت؛ واقعیت {fmtPct(test.coin_planner_pred_vs_real_win.H3[1] * 100, 0)} بود (AUC حدود ۰٫۵ یعنی هیچ). برای همین برنامه سرمایه کوین‌ها را تک‌تک انتخاب نمی‌کند. تحلیل، پشتوانه و آنلاک هر کوین در صفحه خودش هست، با نرخ برد واقعی.
            </p>
          </div>
        </div>
      </Card>

      <Notice tone="warn" icon={<AlertTriangle size={15} />}>
        نتیجه میانه {H_FA[h]} نزدیک صفر است، چون ربات روند معمولاً چند زیان کوچک و گاهی یک سود بزرگ دارد. سود سالانه از همان سودهای بزرگ می‌آید. این‌ها احتمال‌های تاریخی‌اند، نه تضمین؛ در طول یک سال تا {fmtPct(-43, 0)} افت دیده شده است.
      </Notice>
      <div className="flex flex-wrap gap-2">
        <Link href="/copy?autobot=1">
          <Button>فعال‌سازی ربات روند با این سرمایه</Button>
        </Link>
        <Link href="/signals">
          <Button variant="secondary">
            <Info size={15} /> تحلیل ۲۰۰ کوین
          </Button>
        </Link>
      </div>
    </div>
  );
}

function Row({ k, a, b }: { k: string; a: number; b: number }) {
  const close = Math.abs(a - b) <= 0.06;
  return (
    <div className="flex items-center justify-between gap-2 rounded-lg bg-surface-2 px-3 py-1.5">
      <span className="text-muted">{k}</span>
      <span className="num shrink-0">
        پیش‌بینی {fmtPct(a * 100, 0)} • واقعی <b className={close ? "text-long" : "text-warn"}>{fmtPct(b * 100, 0)}</b>
      </span>
    </div>
  );
}
