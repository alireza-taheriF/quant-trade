"use client";

import { useMemo, useState } from "react";
import { AlertTriangle, Calculator as CalcIcon, ShieldCheck } from "lucide-react";
import { calculatePnl, type Signal } from "../../lib/engine";
import { cx, faNum, fmtPct, fmtPrice, fmtSignedUsd, fmtUsd } from "../../lib/format";
import { Card, InfoTip, Notice, NumberField, Segmented, Slider } from "../ui/primitives";

type Target = "tp1" | "tp2" | "tp3";

export function Calculator({ s, defaultMarket = "FUTURES" }: { s: Signal; defaultMarket?: "SPOT" | "FUTURES" }) {
  const [market, setMarket] = useState<"SPOT" | "FUTURES">(s.direction === "SHORT" ? "FUTURES" : defaultMarket);
  const [side, setSide] = useState<"LONG" | "SHORT">(s.direction === "SHORT" ? "SHORT" : "LONG");
  const [mode, setMode] = useState<"margin" | "risk">("margin");
  const [margin, setMargin] = useState("500");
  const [balance, setBalance] = useState("2000");
  const [riskPct, setRiskPct] = useState(1);
  const [lev, setLev] = useState(5);
  const [feePct, setFeePct] = useState("0.05");
  const [hold, setHold] = useState("24");
  const [target, setTarget] = useState<Target>("tp2");

  const entry = (s.range.entryLow + s.range.entryHigh) / 2;
  const effLev = market === "SPOT" ? 1 : lev;
  const slDist = Math.abs(entry - s.range.stopLoss) / entry;
  const marginUsd =
    mode === "margin"
      ? Math.max(0, Number(margin) || 0)
      : Math.max(0, ((Number(balance) || 0) * (riskPct / 100)) / Math.max(1e-6, slDist * effLev));

  const sideMismatch = s.direction !== "NEUTRAL" && side !== s.direction;
  const spotShort = market === "SPOT" && side === "SHORT";

  const res = useMemo(() => {
    if (!(marginUsd > 0) || spotShort) return null;
    const base = {
      marginUsd,
      leverage: effLev,
      entry,
      stopLoss: s.range.stopLoss,
      side,
      market,
      feeRatePerSide: (Number(feePct) || 0) / 100,
      holdHours: Number(hold) || 0,
    } as const;
    return {
      tp1: calculatePnl({ ...base, target: s.range.tp1 }),
      tp2: calculatePnl({ ...base, target: s.range.tp2 }),
      tp3: calculatePnl({ ...base, target: s.range.tp3 }),
    };
  }, [marginUsd, effLev, entry, s.range, side, market, feePct, hold, spotShort]);

  const cur = res?.[target];

  return (
    <Card
      title={
        <span className="flex items-center gap-2">
          <CalcIcon size={17} className="text-brand" /> ماشین‌حساب سود خالص و لیکوئید
        </span>
      }
      subtitle="کارمزد دو طرف معامله و فاندینگ دوره نگهداری کم می‌شود؛ قیمت لیکوئید با مارجین ایزوله و ۰٫۵٪ مارجین نگهداری."
    >
      <div className="flex flex-wrap gap-2">
        <Segmented value={market} onChange={setMarket} options={[{ value: "FUTURES", label: "فیوچرز" }, { value: "SPOT", label: "اسپات" }]} />
        <Segmented
          value={side}
          onChange={setSide}
          options={[
            { value: "LONG", label: "لانگ" },
            { value: "SHORT", label: "شورت" },
          ]}
        />
        <Segmented value={mode} onChange={setMode} options={[{ value: "margin", label: "بر اساس مارجین" }, { value: "risk", label: "بر اساس ریسک" }]} />
      </div>

      <div className="mt-4 grid gap-3 sm:grid-cols-2">
        {mode === "margin" ? (
          <NumberField label="مارجین (USDT)" value={margin} onChange={setMargin} suffix="USDT" min={0} />
        ) : (
          <>
            <NumberField label="موجودی حساب" value={balance} onChange={setBalance} suffix="USDT" min={0} />
            <Slider
              label="ریسک هر معامله"
              value={riskPct}
              onChange={setRiskPct}
              min={0.25}
              max={5}
              step={0.25}
              display={fmtPct(riskPct, 2)}
              hint="اگر حد ضرر بخورد، دقیقاً همین درصد از موجودی از دست می‌رود. مارجین از روی فاصله تا حد ضرر حساب می‌شود."
            />
          </>
        )}
        <NumberField label="کارمزد هر طرف (٪)" value={feePct} onChange={setFeePct} step="0.01" hint="کارمزد taker صرافی خودتان. پیش‌فرض ۰٫۰۵٪ است." />
        <NumberField label="مدت نگهداری (ساعت)" value={hold} onChange={setHold} hint="فاندینگ هر ۸ ساعت با نرخ ۰٫۰۱٪ برآورد می‌شود." />
        {market === "FUTURES" && (
          <div className="sm:col-span-2">
            <Slider label="اهرم" value={lev} onChange={setLev} min={1} max={50} display={`${faNum(lev)}x`} accent={lev > 10 ? "rgb(var(--warn))" : undefined} />
          </div>
        )}
      </div>

      {sideMismatch && (
        <Notice tone="warn" icon={<AlertTriangle size={15} />} className="mt-4">
          جهت انتخابی خلاف سیگنال موتور ({s.direction === "LONG" ? "لانگ" : "شورت"}) است؛ سطوح حد سود و ضرر برای جهت سیگنال ساخته شده‌اند.
        </Notice>
      )}
      {spotShort && (
        <Notice tone="warn" icon={<AlertTriangle size={15} />} className="mt-4">
          در بازار اسپات شورت ممکن نیست. برای این سیگنال فیوچرز را انتخاب کنید.
        </Notice>
      )}

      {res && cur && (
        <>
          <div className="mt-5 grid grid-cols-3 gap-2">
            {(["tp1", "tp2", "tp3"] as Target[]).map((t, i) => (
              <button
                key={t}
                onClick={() => setTarget(t)}
                className={cx(
                  "rounded-xl border p-2.5 text-right transition",
                  target === t ? "border-long/50 bg-long/10" : "border-line bg-surface-2/50 hover:border-line"
                )}
              >
                <div className="text-[11px] text-muted">حد سود {faNum(i + 1)}</div>
                <div className={cx("num mt-1 text-sm font-bold", res[t].netProfit >= 0 ? "text-long" : "text-short")}>{fmtSignedUsd(res[t].netProfit)}</div>
                <div className="num text-[11px] text-muted">{fmtPct(res[t].roiPct, 1, true)}</div>
              </button>
            ))}
          </div>

          <div className="mt-3 grid grid-cols-2 gap-x-6 rounded-xl border border-line p-3 sm:grid-cols-2">
            <Row k="مارجین" v={fmtUsd(marginUsd)} />
            <Row k="حجم پوزیشن" v={fmtUsd(cur.positionSize)} />
            <Row k="قیمت ورود (میانه رنج)" v={fmtPrice(entry)} />
            <Row k="کارمزد صرافی" v={fmtUsd(cur.exchangeFee)} />
            <Row k="فاندینگ تخمینی" v={fmtUsd(cur.funding)} />
            <Row k="زیان در حد ضرر" v={<span className="text-short">{fmtSignedUsd(cur.netLossAtSl)}</span>} />
            <Row k={<span className="flex items-center gap-1">نسبت سود به ریسک <InfoTip text="سود خالص هدف انتخابی تقسیم بر زیان خالص در حد ضرر، هر دو بعد از کارمزد." /></span>} v={`۱ : ${faNum(cur.riskReward, 2)}`} />
            <Row
              k="قیمت لیکوئید"
              v={cur.liquidationPrice ? <span className="text-warn">{fmtPrice(cur.liquidationPrice)}</span> : "ندارد"}
            />
          </div>

          {cur.liquidationPrice && !cur.slBeforeLiquidation ? (
            <Notice tone="short" icon={<AlertTriangle size={15} />} className="mt-3">
              با اهرم {faNum(effLev)}x قیمت لیکوئید ({fmtPrice(cur.liquidationPrice)}) قبل از حد ضرر ({fmtPrice(s.range.stopLoss)}) می‌رسد. اهرم را کم کنید؛ حداکثر اهرم امن برای این حد ضرر حدود{" "}
              <b>{faNum(Math.max(1, Math.floor(1 / (slDist + 0.006))))}x</b> است.
            </Notice>
          ) : (
            <Notice tone="long" icon={<ShieldCheck size={15} />} className="mt-3">
              حد ضرر قبل از قیمت لیکوئید فعال می‌شود. بیشترین زیان این معامله {fmtUsd(Math.abs(cur.netLossAtSl))} است.
            </Notice>
          )}
        </>
      )}
    </Card>
  );
}

function Row({ k, v }: { k: React.ReactNode; v: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-2 border-b border-line/60 py-2 text-xs last:border-0 [&:nth-last-child(2)]:border-0">
      <span className="text-muted">{k}</span>
      <span className="num whitespace-nowrap font-semibold">{v}</span>
    </div>
  );
}
