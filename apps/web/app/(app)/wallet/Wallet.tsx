"use client";

import { useMemo, useState } from "react";
import { ArrowDownToLine, Crown, Fuel, Info, Plus, ShieldCheck, Trash2 } from "lucide-react";
import { uid, useStore } from "../../../lib/store";
import { FEE_RATES, LOW_FUEL_THRESHOLD_USDT, MIN_DEPOSIT_USDT, PRO_PRICE_USDT, simulateHwm, type CopySourceType } from "../../../lib/fees";
import { cx, faNum, fmtDate, fmtPct, fmtSignedUsd, fmtUsd } from "../../../lib/format";
import { Badge, Button, Card, Modal, Notice, NumberField, PageHeader, Segmented } from "../../../components/ui/primitives";
import { LineChart } from "../../../components/charts/charts";

export function Wallet() {
  const { account, update, act, mode, log, toast } = useStore();
  const [depOpen, setDepOpen] = useState(false);
  const [net, setNet] = useState<"TRC20" | "BEP20">("TRC20");
  const [amount, setAmount] = useState("50");
  const [source, setSource] = useState<CopySourceType>("MASTER");
  const [pnls, setPnls] = useState<number[]>([120, -60, 40, 50, -30, 90]);
  const [newPnl, setNewPnl] = useState("");

  const steps = useMemo(() => simulateHwm(pnls, source), [pnls, source]);
  const totalFee = steps.reduce((s, x) => s + x.fee, 0);
  const net0 = steps.length ? steps[steps.length - 1].cumulative : 0;
  const naive = pnls.filter((p) => p > 0).reduce((s, p) => s + p, 0) * FEE_RATES[source].total;

  const deposit = () => {
    const v = Number(amount);
    if (!(v >= MIN_DEPOSIT_USDT)) {
      toast(`حداقل واریز ${faNum(MIN_DEPOSIT_USDT)} USDT است`, "warn");
      return;
    }
    update((a) => {
      const fuel = a.fuel + v;
      return {
        ...a,
        fuel,
        fuelTx: [{ id: uid(), kind: "DEPOSIT", amount: v, at: Date.now(), note: `واریز USDT شبکه ${net} (نمایشی)`, ref: uid() }, ...a.fuelTx],
        subs: a.subs.map((s) => (s.status === "PAUSED_LOW_FUEL" && fuel > 0 ? { ...s, status: "ACTIVE" } : s)),
      };
    });
    log({ tone: "brand", title: "Fuel شارژ شد", body: `${fmtUsd(v)} از شبکه ${net}` });
    toast(`${fmtUsd(v)} به Fuel اضافه شد`);
    setDepOpen(false);
  };

  const buyPro = async () => {
    if (mode === "live") {
      const r = await act("buyPro");
      toast(r.ok ? "اشتراک Pro فعال شد" : "موجودی Fuel برای اشتراک Pro کافی نیست", r.ok ? "ok" : "warn");
      return;
    }
    if (account.fuel < PRO_PRICE_USDT) {
      toast("موجودی Fuel برای اشتراک Pro کافی نیست", "warn");
      return;
    }
    const until = Math.max(Date.now(), account.proUntil ?? 0) + 30 * 86400_000;
    update((a) => ({
      ...a,
      plan: "PRO",
      proUntil: until,
      fuel: a.fuel - PRO_PRICE_USDT,
      fuelTx: [{ id: uid(), kind: "PRO", amount: -PRO_PRICE_USDT, at: Date.now(), note: "اشتراک ماهانه Pro" }, ...a.fuelTx],
    }));
    toast("اشتراک Pro فعال شد");
  };

  const fuelTone = account.fuel <= 0 ? "short" : account.fuel < LOW_FUEL_THRESHOLD_USDT ? "warn" : "long";

  return (
    <div className="space-y-4">
      <PageHeader
        eyebrow="Fuel Wallet"
        title="کیف پول کارمزد"
        subtitle="کارمزد عملکرد و اشتراک Pro از همین کیف پول کم می‌شود. پلتفرم هیچ‌وقت به پول داخل صرافی شما دست نمی‌زند."
        actions={
          <Button onClick={() => setDepOpen(true)}>
            <ArrowDownToLine size={16} /> شارژ Fuel
          </Button>
        }
      />

      <div className="grid gap-4 lg:grid-cols-3">
        <div className="card relative overflow-hidden p-5 lg:col-span-2">
          <div className="pointer-events-none absolute -left-16 -top-16 h-56 w-56 rounded-full bg-brand/15 blur-3xl" />
          <div className="relative flex flex-wrap items-end justify-between gap-4">
            <div>
              <div className="flex items-center gap-2 text-sm text-muted">
                <Fuel size={16} className="text-brand" /> موجودی Fuel
              </div>
              <div className="num mt-2 text-4xl font-extrabold">{fmtUsd(account.fuel)}</div>
              <div className="mt-2">
                <Badge tone={fuelTone}>
                  {account.fuel <= 0 ? "بدهی؛ ورود جدید متوقف" : account.fuel < LOW_FUEL_THRESHOLD_USDT ? "رو به اتمام" : "کافی"}
                </Badge>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3 text-xs">
              <div className="rounded-xl border border-line bg-surface-2/70 p-3">
                <div className="text-muted">کارمزد پرداخت‌شده</div>
                <div className="num mt-1 text-base font-bold">{fmtUsd(account.subs.reduce((s, x) => s + x.feesPaid, 0))}</div>
              </div>
              <div className="rounded-xl border border-line bg-surface-2/70 p-3">
                <div className="text-muted">سود خالص ربات‌ها</div>
                <div className="num mt-1 text-base font-bold text-long">{fmtSignedUsd(account.subs.reduce((s, x) => s + x.cumulativePnl, 0))}</div>
              </div>
            </div>
          </div>
          {account.fuel <= 0 && (
            <Notice tone="short" className="relative mt-4">
              اگر Fuel کافی نباشد، کارمزد کامل ثبت و Fuel منفی (بدهی) می‌شود. با شارژ بعدی اول بدهی و سهم معوق تریدرها تسویه می‌شود.
            </Notice>
          )}
        </div>

        <Card
          title={
            <span className="flex items-center gap-2">
              <Crown size={17} className="text-warn" /> اشتراک Pro
            </span>
          }
          subtitle="سیگنال کامل ۲۰۰ کوین، استودیو بدون محدودیت، هشدار تلگرام با فیلتر دقت."
        >
          <div className="num text-2xl font-extrabold">
            {faNum(PRO_PRICE_USDT)} USDT <span className="text-xs font-medium text-muted">/ ماه</span>
          </div>
          {account.plan === "PRO" && account.proUntil ? (
            <p className="mt-2 text-xs text-long">فعال تا {fmtDate(account.proUntil)}</p>
          ) : (
            <p className="mt-2 text-xs text-muted">از موجودی Fuel پرداخت می‌شود.</p>
          )}
          <Button className="mt-4 w-full" variant={account.plan === "PRO" ? "secondary" : "primary"} onClick={buyPro}>
            {account.plan === "PRO" ? "تمدید یک ماه" : "فعال‌سازی Pro"}
          </Button>
        </Card>
      </div>

      <Card
        title={
          <span className="flex items-center gap-2">
            <ShieldCheck size={17} className="text-brand" /> قانون سقف تاریخی سود (High-Water Mark)
          </span>
        }
        subtitle="سود و زیان معاملات را عوض کنید و ببینید کارمزد دقیقاً کجا گرفته می‌شود. همان تابعی اجرا می‌شود که تسویه واقعی را انجام می‌دهد."
        action={
          <Segmented
            size="sm"
            value={source}
            onChange={setSource}
            options={[
              { value: "MASTER", label: "تریدر مرجع ۲۰٪" },
              { value: "AUTO_BOT", label: "Auto-Bot ۱۵٪" },
            ]}
          />
        }
      >
        <div className="grid gap-5 lg:grid-cols-[1fr_360px]">
          <div>
            <LineChart
              height={220}
              baseline={0}
              format={(v) => fmtUsd(v, 0)}
              labels={steps.map((_, i) => `معامله ${faNum(i + 1)}`)}
              series={[
                { name: "سود تجمعی", values: [0, ...steps.map((s) => s.cumulative)], color: "rgb(var(--brand))", area: true },
                { name: "سقف تاریخی", values: [0, ...steps.map((s) => s.hwm)], color: "rgb(var(--warn))", dashed: true },
              ]}
            />
            <div className="mt-4 overflow-x-auto">
              <table className="w-full min-w-[520px] text-xs">
                <thead className="text-[11px] text-muted">
                  <tr className="border-b border-line">
                    <th className="py-2 text-right font-semibold">#</th>
                    <th className="py-2 text-right font-semibold">سود/زیان</th>
                    <th className="py-2 text-right font-semibold">تجمعی</th>
                    <th className="py-2 text-right font-semibold">سقف</th>
                    <th className="py-2 text-right font-semibold">سود جدید</th>
                    <th className="py-2 text-right font-semibold">کارمزد</th>
                    {source === "MASTER" && <th className="py-2 text-right font-semibold">تریدر / پلتفرم</th>}
                    <th />
                  </tr>
                </thead>
                <tbody className="num">
                  {steps.map((s, i) => (
                    <tr key={i} className="border-b border-line/50">
                      <td className="py-2 text-muted">{faNum(i + 1)}</td>
                      <td className={cx("py-2 font-semibold", s.pnl >= 0 ? "text-long" : "text-short")}>{fmtSignedUsd(s.pnl)}</td>
                      <td className="py-2">{fmtUsd(s.cumulative)}</td>
                      <td className="py-2">{fmtUsd(s.hwm)}</td>
                      <td className="py-2">{s.profitAbove > 0 ? fmtUsd(s.profitAbove) : <span className="text-muted">—</span>}</td>
                      <td className="py-2 font-bold">{s.fee > 0 ? fmtUsd(s.fee) : <span className="font-normal text-muted">۰</span>}</td>
                      {source === "MASTER" && (
                        <td className="py-2 text-muted">
                          {s.fee > 0 ? `${fmtUsd(s.master)} / ${fmtUsd(s.platform)}` : "—"}
                        </td>
                      )}
                      <td className="py-2 text-left">
                        <button className="text-muted hover:text-short" aria-label="حذف" onClick={() => setPnls((p) => p.filter((_, j) => j !== i))}>
                          <Trash2 size={13} />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="mt-3 flex max-w-xs items-end gap-2">
              <div className="flex-1">
                <NumberField label="افزودن معامله (سود یا زیان $)" value={newPnl} onChange={setNewPnl} />
              </div>
              <Button
                variant="secondary"
                onClick={() => {
                  const v = Number(newPnl);
                  if (Number.isFinite(v) && v !== 0) setPnls((p) => [...p, v]);
                  setNewPnl("");
                }}
              >
                <Plus size={16} />
              </Button>
            </div>
          </div>
          <div className="space-y-3">
            <div className="rounded-2xl border border-line bg-surface-2/60 p-4">
              <div className="text-xs text-muted">سود خالص شما</div>
              <div className="num mt-1 text-2xl font-extrabold">{fmtUsd(net0)}</div>
              <div className="mt-3 flex justify-between text-xs">
                <span className="text-muted">کارمزد با HWM</span>
                <b className="num">{fmtUsd(totalFee)}</b>
              </div>
              <div className="mt-1.5 flex justify-between text-xs">
                <span className="text-muted">اگر روی هر سود جدا کارمزد می‌گرفتیم</span>
                <span className="num text-short line-through">{fmtUsd(naive)}</span>
              </div>
              <div className="mt-3 rounded-xl bg-long/10 p-2.5 text-center text-xs text-long">
                صرفه‌جویی شما: <b className="num">{fmtUsd(naive - totalFee)}</b>
              </div>
            </div>
            <Notice tone="info" icon={<Info size={15} />}>
              کارمزد = {fmtPct(FEE_RATES[source].total * 100, 0)} × (سود تجمعی − سقف قبلی)، فقط وقتی سود تجمعی از سقف بالاتر برود. واریز و برداشت روی صرافی روی سقف اثری ندارد؛ فقط سود و زیان معاملات ربات حساب می‌شود.
            </Notice>
          </div>
        </div>
      </Card>

      <Card title="تاریخچه تراکنش‌ها" pad={false}>
        <div className="divide-y divide-line/60">
          {account.fuelTx.map((t) => (
            <div key={t.id} className="flex items-center gap-3 px-4 py-3 text-sm sm:px-5">
              <span
                className={cx(
                  "grid h-9 w-9 place-items-center rounded-xl",
                  t.kind === "DEPOSIT" ? "bg-long/10 text-long" : t.kind === "PRO" ? "bg-warn/10 text-warn" : "bg-brand/10 text-brand"
                )}
              >
                {t.kind === "DEPOSIT" ? <ArrowDownToLine size={16} /> : t.kind === "PRO" ? <Crown size={16} /> : <Fuel size={16} />}
              </span>
              <div className="min-w-0 flex-1">
                <div className="font-semibold">{t.note}</div>
                <div className="text-[11px] text-muted">{fmtDate(t.at, true)}</div>
              </div>
              <span className={cx("num font-bold", t.amount >= 0 ? "text-long" : "text-ink")}>{fmtSignedUsd(t.amount)}</span>
            </div>
          ))}
        </div>
      </Card>

      <Modal open={depOpen} onClose={() => setDepOpen(false)} title="شارژ Fuel با USDT">
        <div className="space-y-4">
          <Segmented
            className="w-full [&>button]:flex-1"
            value={net}
            onChange={setNet}
            options={[
              { value: "TRC20", label: "ترون (TRC20)" },
              { value: "BEP20", label: "BNB Chain (BEP20)" },
            ]}
          />
          <div className="rounded-2xl border border-dashed border-warn/50 bg-warn/5 p-4 text-center text-xs leading-6">
            <div className="font-bold text-warn">{mode === "live" ? "سرویس آدرس واریز هنوز راه‌اندازی نشده" : "حالت نمایشی — آدرس واقعی ساخته نمی‌شود"}</div>
            <p className="mt-1 text-muted">
              در نسخه عملیاتی برای هر کاربر یک آدرس اختصاصی {net} از کلید عمومی (xpub) مشتق می‌شود و هیچ کلید خصوصی روی سرور نیست. به هیچ آدرسی در این صفحه پول نفرستید.
            </p>
          </div>
          <NumberField label="مبلغ" value={amount} onChange={setAmount} suffix="USDT" min={MIN_DEPOSIT_USDT} />
          <ul className="space-y-1.5 text-[11px] leading-5 text-muted">
            <li>• فقط USDT با قرارداد رسمی پذیرفته می‌شود؛ توکن‌های جعلی با نام USDT نادیده گرفته می‌شوند.</li>
            <li>• اعتبار بعد از {net === "TRC20" ? "۲۰" : "۱۵"} تأیید بلاک اضافه می‌شود. هر تراکنش فقط یک بار حساب می‌شود.</li>
            <li>• حداقل واریز {faNum(MIN_DEPOSIT_USDT)} USDT.</li>
          </ul>
          {mode !== "live" && (
            <Button className="w-full" onClick={deposit}>
              شبیه‌سازی واریز تأییدشده
            </Button>
          )}
        </div>
      </Modal>
    </div>
  );
}
