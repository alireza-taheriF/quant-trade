"use client";

import Link from "next/link";
import { useState } from "react";
import { Bot, Briefcase, Pause, Play, Settings2, Square, Users, X } from "lucide-react";
import { ERROR_FA, positionPnl, useStore, type Subscription, type SubStatus } from "../../../lib/store";
import { usePriceMap } from "../../../lib/hooks";
import { EXCHANGES } from "../../../lib/masters";
import { FEE_RATES } from "../../../lib/fees";
import { cx, faNum, fmtPct, fmtPrice, fmtRelative, fmtSignedUsd, fmtUsd } from "../../../lib/format";
import { Badge, Button, Card, DirectionBadge, Empty, InfoTip, Modal, PageHeader, Slider, Stat, type Tone } from "../../../components/ui/primitives";
import { CoinIcon } from "../../../components/ui/CoinIcon";

const STATUS: Record<SubStatus, { label: string; tone: Tone }> = {
  ACTIVE: { label: "فعال", tone: "long" },
  PAUSED_RISK: { label: "متوقف (قفل ریسک)", tone: "warn" },
  PAUSED_LOW_FUEL: { label: "متوقف (Fuel ناکافی)", tone: "warn" },
  STOPPED: { label: "پایان‌یافته", tone: "muted" },
};

export function Portfolio() {
  const { account, act, mode, closePosition, toast } = useStore();
  const prices = usePriceMap();
  const [edit, setEdit] = useState<Subscription | null>(null);
  const [closing, setClosing] = useState<string | null>(null);

  const unrealized = account.positions.reduce((s, p) => s + positionPnl(p, prices[p.symbol] ?? p.entry).pnl, 0);
  const margin = account.positions.reduce((s, p) => s + p.marginUsd, 0);
  const fees = account.subs.reduce((s, x) => s + x.feesPaid, 0);

  const setStatus = async (id: string, status: SubStatus) => {
    const r = await act("updateSub", { id, status });
    if (!r.ok) toast(ERROR_FA[r.error ?? ""] ?? "تغییر وضعیت انجام نشد", "err");
    else toast(`وضعیت ربات: ${STATUS[status].label}`);
  };

  const [resume, setResume] = useState<Subscription | null>(null);
  const call = async (action: string, payload: Record<string, unknown>, ok: string) => {
    const r = await act(action, payload);
    if (!r.ok) toast(ERROR_FA[r.error ?? ""] ?? "انجام نشد", "err");
    else toast(ok);
    return r.ok;
  };
  const killed = (s: Subscription) => s.status === "PAUSED_RISK" && (s.pausedReason ?? "").startsWith("KILL_SWITCH");

  const live = account.subs.filter((s) => s.status !== "STOPPED");
  const ended = account.subs.filter((s) => s.status === "STOPPED");

  return (
    <div className="space-y-4">
      <PageHeader
        title="ربات‌ها و پوزیشن‌ها"
        subtitle="هر ربات قفل‌های ریسک خودش را دارد. بستن دستی روی صرافی هم شناسایی و در سود و کارمزد لحاظ می‌شود."
        actions={
          <Link href="/copy">
            <Button>
              <Bot size={16} /> ربات جدید
            </Button>
          </Link>
        }
      />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="سود/زیان باز" value={<span className="num">{fmtSignedUsd(unrealized)}</span>} tone={unrealized >= 0 ? "long" : "short"} />
        <Stat label="مارجین درگیر" value={<span className="num">{fmtUsd(margin, 0)}</span>} />
        <Stat label="ربات فعال" value={<span className="num">{faNum(account.subs.filter((s) => s.status === "ACTIVE").length)}</span>} />
        <Stat label="کارمزد پرداخت‌شده" value={<span className="num">{fmtUsd(fees)}</span>} sub="فقط روی سود جدید" />
      </div>

      <Card title="ربات‌های من" pad={false}>
        {live.length === 0 ? (
          <div className="p-5 pt-0">
            <Empty icon={<Bot />} title="هنوز رباتی ندارید" body="Auto-Bot را فعال کنید یا از یک تریدر مرجع کپی بگیرید." action={<Link href="/copy"><Button>شروع</Button></Link>} />
          </div>
        ) : (
          <div className="divide-y divide-line/60">
            {live.map((s) => {
              const ex = account.exchanges.find((e) => e.id === s.exchangeId);
              const below = s.hwm - s.cumulativePnl;
              const rate = FEE_RATES[s.source].total;
              const openN = account.positions.filter((p) => p.subId === s.id).length;
              return (
                <div key={s.id} className="flex flex-wrap items-center gap-4 px-4 py-4 sm:px-5">
                  <span className={cx("grid h-11 w-11 shrink-0 place-items-center rounded-2xl", s.source === "AUTO_BOT" ? "bg-brand/10 text-brand" : "bg-info/10 text-info")}>
                    {s.source === "AUTO_BOT" ? <Bot size={20} /> : <Users size={20} />}
                  </span>
                  <div className="min-w-[200px] flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-bold">{s.name}</span>
                      <Badge tone={STATUS[s.status].tone}>{STATUS[s.status].label}</Badge>
                    </div>
                    <div className="mt-1 text-[11px] text-muted">
                      {ex ? `${EXCHANGES[ex.exchange].name} • ${ex.label}` : "صرافی حذف شده"} • {s.market === "SPOT" ? "اسپات" : `فیوچرز تا ${faNum(s.maxLeverage)}x`} • تخصیص {faNum(s.allocationPct)}٪ • توقف روزانه {faNum(s.dailyStopPct)}٪ • لغزش {fmtPct(s.maxSlippagePct, 1)}
                      {s.minConfidence > 0 && <> • دقت ≥ {faNum(s.minConfidence)}٪</>}
                    </div>
                  </div>
                  <div className="grid grid-cols-3 gap-4 text-xs">
                    <div>
                      <div className="text-muted">سود خالص</div>
                      <div className={cx("num mt-0.5 font-bold", s.cumulativePnl >= 0 ? "text-long" : "text-short")}>{fmtSignedUsd(s.cumulativePnl)}</div>
                    </div>
                    <div>
                      <div className="flex items-center gap-1 text-muted">
                        سقف تاریخی <InfoTip text={`کارمزد ${fmtPct(rate * 100, 0)} فقط وقتی گرفته می‌شود که سود تجمعی از این عدد بالاتر برود.`} />
                      </div>
                      <div className="num mt-0.5 font-bold">{fmtUsd(s.hwm)}</div>
                    </div>
                    <div>
                      <div className="text-muted">{below > 0 ? "تا کارمزد بعدی" : "پوزیشن باز"}</div>
                      <div className="num mt-0.5 font-bold">{below > 0 ? fmtUsd(below) : faNum(openN)}</div>
                    </div>
                  </div>
                  {s.budget !== undefined && (
                    <div className="space-y-2 rounded-xl border border-line p-2.5 text-xs">
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge tone={s.execMode === "LIVE" ? "warn" : "info"}>{s.execMode === "LIVE" ? "حساب واقعی" : "Paper"}</Badge>
                        <span className="text-muted">بودجه فعال:</span>
                        {[1000, 2500, 5000].map((b) => (
                          <button
                            key={b}
                            type="button"
                            onClick={() => b !== s.budget && call("setBotBudget", { id: s.id, budget: b }, `بودجه ربات: ${b.toLocaleString("en-US")}$`)}
                            className={cx("num rounded-lg border px-2 py-0.5", b === s.budget ? "border-brand bg-brand/15 text-ink" : "border-line text-muted hover:text-ink")}
                          >
                            {faNum(b)}$
                          </button>
                        ))}
                      </div>
                      {killed(s) && <p className="text-warn">{s.pausedReason?.replace("KILL_SWITCH:", "Kill Switch:")}</p>}
                    </div>
                  )}
                  <div className="flex gap-1.5">
                    {killed(s) ? (
                      <Button size="sm" variant="secondary" onClick={() => setResume(s)}>
                        <Play size={14} /> ادامه دستی
                      </Button>
                    ) : s.status === "ACTIVE" ? (
                      <Button size="sm" variant="secondary" onClick={() => setStatus(s.id, "PAUSED_RISK")}>
                        <Pause size={14} /> توقف
                      </Button>
                    ) : (
                      <Button
                        size="sm"
                        variant="secondary"
                        disabled={s.status === "PAUSED_LOW_FUEL" && account.fuel <= 0}
                        onClick={() => setStatus(s.id, "ACTIVE")}
                      >
                        <Play size={14} /> ادامه
                      </Button>
                    )}
                    <Button size="sm" variant="ghost" onClick={() => setEdit(s)} aria-label="تنظیمات">
                      <Settings2 size={15} />
                    </Button>
                    <Button size="sm" variant="ghost" onClick={() => setStatus(s.id, "STOPPED")} aria-label="پایان">
                      <Square size={14} />
                    </Button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </Card>

      <Card title="پوزیشن‌های باز" subtitle="قیمت فعلی از فید بازار؛ سود/زیان بعد از کارمزد دو طرف." pad={false}>
        {account.positions.length === 0 ? (
          <div className="p-5 pt-0">
            <Empty icon={<Briefcase />} title="پوزیشن بازی وجود ندارد" />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] text-sm">
              <thead className="border-y border-line bg-surface-2/60 text-[11px] text-muted">
                <tr>
                  <th className="px-4 py-2.5 text-right font-semibold">نماد</th>
                  <th className="px-3 py-2.5 text-right font-semibold">ربات</th>
                  <th className="px-3 py-2.5 text-right font-semibold">ورود / فعلی</th>
                  <th className="px-3 py-2.5 text-right font-semibold">حد ضرر / سود</th>
                  <th className="px-3 py-2.5 text-right font-semibold">مارجین</th>
                  <th className="px-3 py-2.5 text-right font-semibold">سود/زیان</th>
                  <th className="px-4 py-2.5" />
                </tr>
              </thead>
              <tbody>
                {account.positions.map((p) => {
                  const price = prices[p.symbol] ?? p.entry;
                  const { pnl, pct } = positionPnl(p, price);
                  const sub = account.subs.find((s) => s.id === p.subId);
                  return (
                    <tr key={p.id} className="border-b border-line/50 last:border-0">
                      <td className="px-4 py-3">
                        <Link href={`/coins/${p.symbol}`} className="flex items-center gap-2">
                          <CoinIcon symbol={p.symbol} size={28} />
                          <span>
                            <span className="flex items-center gap-1.5 font-bold">
                              {p.symbol} <DirectionBadge d={p.side} />
                            </span>
                            <span className="text-[11px] text-muted">
                              {faNum(p.leverage)}x • {fmtRelative(p.openedAt)}
                            </span>
                          </span>
                        </Link>
                      </td>
                      <td className="px-3 text-xs text-muted">{sub?.name ?? "—"}</td>
                      <td className="num px-3 text-xs">
                        {fmtPrice(p.entry)}
                        <br />
                        <span className="font-semibold">{fmtPrice(price)}</span>
                      </td>
                      <td className="num px-3 text-xs">
                        <span className="text-short">{fmtPrice(p.stopLoss)}</span>
                        <br />
                        <span className="text-long">{fmtPrice(p.takeProfit)}</span>
                      </td>
                      <td className="num px-3 text-xs">{fmtUsd(p.marginUsd, 0)}</td>
                      <td className={cx("num px-3 font-bold", pnl >= 0 ? "text-long" : "text-short")}>
                        {fmtSignedUsd(pnl)}
                        <div className="text-[11px] font-medium">{fmtPct(pct, 1, true)}</div>
                      </td>
                      <td className="px-4 text-left">
                        <Button size="sm" variant="outline" onClick={() => setClosing(p.id)}>
                          <X size={14} /> بستن
                        </Button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {ended.length > 0 && (
        <Card title="ربات‌های پایان‌یافته">
          <div className="space-y-2 text-xs">
            {ended.map((s) => (
              <div key={s.id} className="flex justify-between rounded-xl bg-surface-2/60 px-3 py-2">
                <span>{s.name}</span>
                <span className={cx("num font-bold", s.cumulativePnl >= 0 ? "text-long" : "text-short")}>{fmtSignedUsd(s.cumulativePnl)}</span>
              </div>
            ))}
          </div>
        </Card>
      )}

      <Modal
        open={!!closing}
        onClose={() => setClosing(null)}
        title="بستن پوزیشن"
        footer={
          <>
            <Button variant="ghost" onClick={() => setClosing(null)}>
              انصراف
            </Button>
            <Button
              variant="danger"
              onClick={async () => {
                const p = account.positions.find((x) => x.id === closing);
                if (p) {
                  if (mode === "live") {
                    const r = await act("closePosition", { id: p.id });
                    toast(r.ok ? `دستور بستن ${p.symbol} به موتور اجرا رفت` : ERROR_FA[r.error ?? ""] ?? "ارسال نشد", r.ok ? "ok" : "err");
                  } else {
                    closePosition(p.id, prices[p.symbol] ?? p.entry, "بستن دستی از داشبورد");
                    toast(`${p.symbol} بسته شد`);
                  }
                }
                setClosing(null);
              }}
            >
              بستن با قیمت بازار
            </Button>
          </>
        }
      >
        <p className="text-sm leading-7 text-muted">
          پوزیشن با سفارش بازار و reduceOnly بسته می‌شود. اگر سود باعث عبور از سقف تاریخی شود، کارمزد همان لحظه از Fuel کسر می‌شود.
        </p>
      </Modal>

      <EditSub sub={edit} onClose={() => setEdit(null)} />
      {resume && (
        <Modal open onClose={() => setResume(null)} title={`ادامه دستی ${resume.name}`}>
          <div className="space-y-3 text-sm">
            <p>{resume.pausedReason}</p>
            <p className="text-muted">با ادامه، «اوج ارزش» ربات به ارزش فعلی ریست می‌شود و Kill Switch از همین نقطه دوباره ۱۰٪ افت را می‌سنجد. پیش از ادامه، علت افت را بررسی کنید.</p>
            <Button
              className="w-full"
              onClick={async () => {
                if (await call("resumeBot", { id: resume.id, confirm: "RESUME" }, "ربات دوباره فعال شد")) setResume(null);
              }}
            >
              تأیید و ادامه
            </Button>
          </div>
        </Modal>
      )}
    </div>
  );
}

function EditSub({ sub, onClose }: { sub: Subscription | null; onClose: () => void }) {
  const { act, toast } = useStore();
  const [alloc, setAlloc] = useState(sub?.allocationPct ?? 25);
  const [stop, setStop] = useState(sub?.dailyStopPct ?? 5);
  const [slip, setSlip] = useState(sub?.maxSlippagePct ?? 0.5);
  const [lev, setLev] = useState(sub?.maxLeverage ?? 5);
  const [key, setKey] = useState<string | null>(null);
  if (sub && key !== sub.id) {
    setKey(sub.id);
    setAlloc(sub.allocationPct);
    setStop(sub.dailyStopPct);
    setSlip(sub.maxSlippagePct);
    setLev(sub.maxLeverage);
  }
  return (
    <Modal
      open={!!sub}
      onClose={onClose}
      title={`قفل‌های ریسک — ${sub?.name ?? ""}`}
      footer={
        <Button
          onClick={async () => {
            if (!sub) return;
            const r = await act("updateSub", { id: sub.id, allocationPct: alloc, dailyStopPct: stop, maxSlippagePct: slip, maxLeverage: lev });
            toast(r.ok ? "تنظیمات ذخیره شد" : ERROR_FA[r.error ?? ""] ?? "ذخیره نشد", r.ok ? "ok" : "err");
            if (r.ok) onClose();
          }}
        >
          ذخیره
        </Button>
      }
    >
      <div className="space-y-5">
        <Slider label="سقف تخصیص هر ورود" value={alloc} onChange={setAlloc} min={5} max={100} step={5} display={`${faNum(alloc)}٪`} />
        <Slider label="سقف ضرر روزانه" value={stop} onChange={setStop} min={1} max={20} display={`${faNum(stop)}٪`} />
        <Slider label="محافظ لغزش" value={slip} onChange={setSlip} min={0.1} max={2} step={0.1} display={fmtPct(slip, 1)} />
        {sub?.market === "FUTURES" && <Slider label="سقف اهرم" value={lev} onChange={setLev} min={1} max={20} display={`${faNum(lev)}x`} />}
        <p className="text-[11px] text-muted">تغییرات از معامله بعدی اعمال می‌شوند و پوزیشن‌های باز را تغییر نمی‌دهند.</p>
      </div>
    </Modal>
  );
}
