"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { AlertTriangle, Fuel, Gauge as GaugeIcon, Lock, Percent, Plug, ShieldCheck, Siren } from "lucide-react";
import { ERROR_FA, uid, useStore, type Subscription } from "../../lib/store";
import { EXCHANGES, type Master } from "../../lib/masters";
import { FEE_RATES, MIN_DEPOSIT_USDT, proportionalMargin } from "../../lib/fees";
import { faNum, fmtPct, fmtUsd } from "../../lib/format";
import { Button, InfoTip, Modal, Notice, Segmented, Slider } from "../ui/primitives";

export function SubscribeModal({
  open,
  onClose,
  master,
  strategyId,
}: {
  open: boolean;
  onClose: () => void;
  master?: Master;
  strategyId?: string;
}) {
  const { account, act, toast, mode } = useStore();
  const isAuto = !master;
  const strategies = account.strategies;
  const [stratId, setStratId] = useState<string>(strategyId ?? "trend");
  const [exchangeId, setExchangeId] = useState(account.exchanges[0]?.id ?? "");
  const [market, setMarket] = useState<"SPOT" | "FUTURES">(master?.market ?? "FUTURES");
  const [alloc, setAlloc] = useState(25);
  const [dailyStop, setDailyStop] = useState(5);
  const [slip, setSlip] = useState(0.5);
  const [maxLev, setMaxLev] = useState(Math.min(5, master?.maxLeverage ?? 5));
  const [minConf, setMinConf] = useState(55);
  const [ack, setAck] = useState(false);

  useEffect(() => {
    if (strategyId) setStratId(strategyId);
  }, [strategyId]);
  useEffect(() => {
    if (!exchangeId && account.exchanges[0]) setExchangeId(account.exchanges[0].id);
  }, [account.exchanges, exchangeId]);

  const ex = account.exchanges.find((e) => e.id === exchangeId);
  const levCap = market === "SPOT" ? 1 : master ? master.maxLeverage : 20;
  const rate = FEE_RATES[isAuto ? "AUTO_BOT" : "MASTER"];
  const fuelOk = account.fuel >= MIN_DEPOSIT_USDT;
  const exampleMargin = ex ? proportionalMargin(10000, 800, ex.balanceUsdt, alloc) : 0;
  const strategyName = useMemo(() => {
    if (master) return master.name;
    if (stratId === "trend") return "ربات روند BTC/ETH";
    if (stratId === "default") return "Auto-Bot • سیگنال‌های ۵لایه";
    return `Auto-Bot • ${strategies.find((s) => s.id === stratId)?.name ?? "استراتژی شخصی"}`;
  }, [master, stratId, strategies]);

  const verified = !ex || ex.verified !== false;
  const canSubmit = !!ex && ex.isSubAccount && verified && ack && fuelOk;
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    if (!ex) return;
    const sub: Subscription = {
      id: uid(),
      source: isAuto ? "AUTO_BOT" : "MASTER",
      masterId: master?.id,
      strategyId: isAuto && stratId !== "default" && stratId !== "trend" ? stratId : undefined,
      name: strategyName,
      exchangeId: ex.id,
      market,
      allocationPct: alloc,
      dailyStopPct: dailyStop,
      maxSlippagePct: slip,
      maxLeverage: market === "SPOT" ? 1 : Math.min(maxLev, levCap),
      minConfidence: isAuto && stratId !== "trend" ? minConf : 0,
      status: "ACTIVE",
      cumulativePnl: 0,
      hwm: 0,
      feesPaid: 0,
      createdAt: Date.now(),
    };
    setBusy(true);
    const r = await act("createSub", { sub, ...sub, botKind: isAuto && stratId === "trend" ? "TREND" : "SIGNALS" });
    setBusy(false);
    if (!r.ok) {
      toast(ERROR_FA[r.error ?? ""] ?? "فعال‌سازی انجام نشد", "err");
      return;
    }
    toast(mode === "live" ? "ربات فعال شد. execution-engine از سیگنال بعدی اجرا می‌کند." : "ربات فعال شد. از سیگنال بعدی اجرا می‌شود.");
    setAck(false);
    onClose();
  };

  return (
    <Modal open={open} onClose={onClose} size="lg" title={isAuto ? "فعال‌سازی Auto-Bot" : `کپی از ${master?.name}`}>
      {account.exchanges.length === 0 ? (
        <div className="space-y-4">
          <Notice tone="warn" icon={<Plug size={15} />}>
            هنوز صرافی متصل نکرده‌اید. ربات فقط با کلید API بدون دسترسی برداشت روی حساب خود شما معامله می‌کند.
          </Notice>
          <Link href="/exchanges" onClick={onClose}>
            <Button className="w-full">اتصال صرافی</Button>
          </Link>
        </div>
      ) : (
        <div className="space-y-5">
          {isAuto && (
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="label">استراتژی</label>
                <select className="input" value={stratId} onChange={(e) => setStratId(e.target.value)}>
                  <option value="trend">ربات روند BTC/ETH (پیشنهادی؛ هر سال ۲۰۲۱–۲۰۲۶ در بک‌تست مثبت)</option>
                  <option value="default">سیگنال‌های ۵لایه تک‌کوین (نرخ برد واقعی حدود ۵۲٪)</option>
                  {strategies.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </select>
              </div>
              {stratId !== "trend" && <Slider
                label="حداقل نرخ برد واقعی سیگنال"
                value={minConf}
                onChange={setMinConf}
                min={50}
                max={65}
                step={1}
                display={fmtPct(minConf, 0)}
                hint="ربات فقط سیگنال‌هایی را اجرا می‌کند که نرخ برد واقعی سیگنال‌های مشابهشان در ۱۲ ماه اخیر بالاتر از این عدد بوده است."
              />}
            </div>
          )}

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="label">حساب صرافی</label>
              <select className="input" value={exchangeId} onChange={(e) => setExchangeId(e.target.value)}>
                {account.exchanges.map((e) => (
                  <option key={e.id} value={e.id}>
                    {EXCHANGES[e.exchange].name} — {e.label} ({fmtUsd(e.balanceUsdt, 0)})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="label">بازار</label>
              <Segmented
                className="w-full [&>button]:flex-1"
                value={market}
                onChange={setMarket}
                options={
                  master?.market === "SPOT"
                    ? [{ value: "SPOT", label: "اسپات" }]
                    : [
                        { value: "FUTURES", label: "فیوچرز" },
                        { value: "SPOT", label: "اسپات (فقط لانگ)" },
                      ]
                }
              />
            </div>
          </div>

          {ex && !verified && (
            <Notice tone="warn" icon={<AlertTriangle size={15} />}>
              کلید این صرافی هنوز در صف بررسی امنیتی است. بعد از تأیید نبود مجوز برداشت، می‌توانید ربات را فعال کنید.
            </Notice>
          )}
          {ex && !ex.isSubAccount && (
            <Notice tone="short" icon={<AlertTriangle size={15} />}>
              این کلید مال حساب اصلی است. کپی‌ترید فقط روی ساب‌اکانت اختصاصی فعال می‌شود؛ وگرنه معامله دستی شما روی همان نماد با پوزیشن ربات قاطی می‌شود و سود و کارمزد قابل تفکیک نیست.
            </Notice>
          )}

          <div className="rounded-2xl border border-line bg-surface-2/40 p-4">
            <div className="mb-4 flex items-center gap-2 text-sm font-bold">
              <Lock size={16} className="text-brand" /> قفل‌های امنیتی (اجباری)
            </div>
            <div className="grid gap-5 sm:grid-cols-2">
              <Slider
                label={<span className="flex items-center gap-1.5"><Percent size={13} /> حجم‌گذاری نسبی — سقف هر ورود</span>}
                value={alloc}
                onChange={setAlloc}
                min={5}
                max={100}
                step={5}
                display={`${faNum(alloc)}٪`}
                hint={isAuto ? "حداکثر درصد موجودی که یک پوزیشن می‌تواند مارجین بگیرد." : "همان درصدی از موجودی که تریدر مرجع مصرف کرده روی موجودی شما اعمال می‌شود، ولی هرگز بیشتر از این سقف."}
              />
              <Slider
                label={<span className="flex items-center gap-1.5"><Siren size={13} /> سقف ضرر روزانه</span>}
                value={dailyStop}
                onChange={setDailyStop}
                min={1}
                max={20}
                display={`${faNum(dailyStop)}٪`}
                accent={dailyStop > 10 ? "rgb(var(--warn))" : undefined}
                hint="اگر زیان محقق امروز به این درصد موجودی برسد، ربات تا پایان روز (UTC) معامله جدید باز نمی‌کند."
              />
              <Slider
                label={<span className="flex items-center gap-1.5"><GaugeIcon size={13} /> محافظ لغزش قیمت</span>}
                value={slip}
                onChange={setSlip}
                min={0.1}
                max={2}
                step={0.1}
                display={fmtPct(slip, 1)}
                hint="اگر قیمت لحظه اجرا بیش از این درصد با قیمت سیگنال فاصله داشته باشد، سفارش فرستاده نمی‌شود."
              />
              {market === "FUTURES" && (
                <Slider
                  label="سقف اهرم"
                  value={Math.min(maxLev, levCap)}
                  onChange={setMaxLev}
                  min={1}
                  max={levCap}
                  display={`${faNum(Math.min(maxLev, levCap))}x`}
                  accent={maxLev > 10 ? "rgb(var(--warn))" : undefined}
                  hint="اهرم هر معامله هرگز از این عدد بیشتر نمی‌شود، حتی اگر سیگنال یا تریدر مرجع اهرم بالاتری داشته باشد."
                />
              )}
            </div>
            {ex && !isAuto && (
              <p className="mt-4 text-[11px] leading-5 text-muted">
                مثال: اگر تریدر مرجع با موجودی ۱۰٬۰۰۰$ پوزیشنی با مارجین ۸۰۰$ (۸٪) باز کند، روی موجودی {fmtUsd(ex.balanceUsdt, 0)} شما مارجین{" "}
                <b className="text-ink">{fmtUsd(exampleMargin)}</b> گذاشته می‌شود.
              </p>
            )}
          </div>

          <div className="rounded-2xl border border-brand/30 bg-brand/5 p-4 text-xs leading-6">
            <div className="mb-1 flex items-center gap-1.5 text-sm font-bold">
              <ShieldCheck size={16} className="text-brand" /> کارمزد فقط روی سود خالص جدید
              <InfoTip text="High-Water Mark: اگر ۱۰۰$ سود کنید، بعد ۴۰$ زیان و دوباره ۶۰$ سود، برای ۶۰$ دوم کارمزدی نمی‌دهید چون فقط به سقف قبلی برگشته‌اید." />
            </div>
            {isAuto ? (
              <>
                <b>{fmtPct(rate.total * 100, 0)}</b> سود جدید بالای سقف تاریخی، از کیف پول Fuel.
              </>
            ) : (
              <>
                <b>{fmtPct(rate.total * 100, 0)}</b> سود جدید بالای سقف تاریخی: {fmtPct(rate.master * 100, 0)} سهم تریدر مرجع و {fmtPct(rate.platform * 100, 0)} سهم پلتفرم.
              </>
            )}{" "}
            زیان کارمزد ندارد و سقف تاریخی با زیان پایین نمی‌آید.
          </div>

          {!fuelOk && (
            <Notice tone="warn" icon={<Fuel size={15} />}>
              موجودی Fuel شما {fmtUsd(account.fuel)} است. برای فعال‌سازی دست‌کم {fmtUsd(MIN_DEPOSIT_USDT, 0)} لازم است.{" "}
              <Link href="/wallet" className="font-bold underline" onClick={onClose}>
                شارژ Fuel
              </Link>
            </Notice>
          )}

          <label className="flex cursor-pointer items-start gap-2.5 text-xs leading-6">
            <input type="checkbox" checked={ack} onChange={(e) => setAck(e.target.checked)} className="mt-1.5 h-4 w-4 accent-[rgb(var(--brand))]" />
            <span className="text-muted">
              می‌دانم معامله رمزارز، به‌ویژه با اهرم، می‌تواند به زیان بخش زیادی از سرمایه منجر شود؛ عملکرد گذشته تضمین آینده نیست؛ و حساب صرافی و ریسک‌های آن (از جمله محدودیت‌های صرافی برای کاربران ایرانی) با خود من است.
            </span>
          </label>

          <div className="flex flex-wrap justify-end gap-2">
            <Button variant="ghost" onClick={onClose}>
              انصراف
            </Button>
            <Button disabled={!canSubmit || busy} onClick={submit}>
              {isAuto ? "فعال‌سازی ربات" : "شروع کپی"}
            </Button>
          </div>
        </div>
      )}
    </Modal>
  );
}
