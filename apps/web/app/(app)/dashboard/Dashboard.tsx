"use client";

import Link from "next/link";
import { useMemo } from "react";
import { ArrowLeft, Bell, Bot, CheckCircle2, Circle, Fuel, Plug, ShieldCheck, Users, Wallet } from "lucide-react";
import { useAnalyses, usePriceMap } from "../../../lib/hooks";
import { positionPnl, useStore } from "../../../lib/store";
import { cx, faNum, fmtPct, fmtPrice, fmtRelative, fmtSignedUsd, fmtUsd } from "../../../lib/format";
import { LOW_FUEL_THRESHOLD_USDT } from "../../../lib/fees";
import { Badge, Button, Card, DirectionBadge, Notice, PageHeader, Stat } from "../../../components/ui/primitives";
import { Gauge } from "../../../components/charts/charts";
import { SignalCard } from "../../../components/signal/SignalCard";
import { CoinIcon } from "../../../components/ui/CoinIcon";

export function Dashboard() {
  const { account, market } = useStore();
  const analyses = useAnalyses(account.defaultHorizon);
  const prices = usePriceMap();

  const top = useMemo(
    () => analyses.filter((a) => a.signal.actionable).sort((x, y) => (y.signal.winRate ?? 0) - (x.signal.winRate ?? 0) || Math.abs(y.signal.totalScore - 50) - Math.abs(x.signal.totalScore - 50)).slice(0, 6),
    [analyses]
  );
  const movers = useMemo(() => [...analyses].sort((x, y) => y.coin.change24h - x.coin.change24h), [analyses]);
  const dist = useMemo(() => {
    const l = analyses.filter((a) => a.signal.direction === "LONG").length;
    const s = analyses.filter((a) => a.signal.direction === "SHORT").length;
    return { l, s, n: analyses.length - l - s };
  }, [analyses]);

  const unrealized = account.positions.reduce((sum, p) => sum + positionPnl(p, prices[p.symbol] ?? p.entry).pnl, 0);
  const realized = account.subs.reduce((sum, s) => sum + s.cumulativePnl, 0);
  const balance = account.exchanges.reduce((sum, e) => sum + e.balanceUsdt, 0);
  const activeBots = account.subs.filter((s) => s.status === "ACTIVE").length;

  const steps = [
    { done: account.exchanges.length > 0, title: "اتصال صرافی با کلید بدون برداشت", href: "/exchanges", icon: Plug },
    { done: account.fuel >= 10, title: "شارژ کیف پول کارمزد (Fuel)", href: "/wallet", icon: Fuel },
    { done: account.subs.length > 0, title: "انتخاب Auto-Bot یا تریدر مرجع", href: "/copy", icon: Users },
    { done: account.telegram.linked, title: "اتصال ربات تلگرام برای هشدارها", href: "/telegram", icon: Bell },
  ];
  const doneCount = steps.filter((s) => s.done).length;

  return (
    <div className="space-y-4">
      <PageHeader
        title={`سلام، ${account.name}`}
        subtitle="وضعیت ربات‌ها، پوزیشن‌ها و بهترین سیگنال‌های همین لحظه در یک نگاه."
        actions={
          <Link href="/signals">
            <Button variant="secondary">
              همه سیگنال‌ها <ArrowLeft size={16} />
            </Button>
          </Link>
        }
      />

      {account.fuel < LOW_FUEL_THRESHOLD_USDT && (
        <Notice tone="warn" icon={<Fuel size={15} />}>
          موجودی Fuel کمتر از {fmtUsd(LOW_FUEL_THRESHOLD_USDT)} است. اگر به صفر برسد، ربات‌ها پوزیشن جدید باز نمی‌کنند (پوزیشن‌های باز مدیریت می‌شوند).{" "}
          <Link href="/wallet" className="font-bold text-warn underline">
            شارژ کنید
          </Link>
        </Notice>
      )}

      {doneCount < steps.length && (
        <Card
          title="راه‌اندازی حساب"
          subtitle={`${faNum(doneCount)} از ${faNum(steps.length)} مرحله انجام شده`}
          action={
            <div className="h-2 w-28 overflow-hidden rounded-full bg-line" dir="ltr">
              <div className="h-full rounded-full bg-brand transition-all" style={{ width: `${(doneCount / steps.length) * 100}%` }} />
            </div>
          }
        >
          <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-4">
            {steps.map((s) => (
              <Link
                key={s.title}
                href={s.href}
                className={cx(
                  "flex items-center gap-3 rounded-xl border p-3 text-[13px] transition",
                  s.done ? "border-long/25 bg-long/5 text-muted" : "border-line hover:border-brand/50 hover:bg-surface-2"
                )}
              >
                {s.done ? <CheckCircle2 size={18} className="shrink-0 text-long" /> : <Circle size={18} className="shrink-0 text-muted" />}
                <span className={cx("flex-1", s.done && "line-through decoration-muted/40")}>{s.title}</span>
                {!s.done && <ArrowLeft size={14} className="text-brand" />}
              </Link>
            ))}
          </div>
        </Card>
      )}

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="موجودی صرافی‌ها" value={<span className="num">{fmtUsd(balance, 0)}</span>} sub={`${faNum(account.exchanges.length)} حساب متصل`} />
        <Stat
          label="سود/زیان باز"
          value={<span className="num">{fmtSignedUsd(unrealized)}</span>}
          tone={unrealized >= 0 ? "long" : "short"}
          sub={`${faNum(account.positions.length)} پوزیشن باز`}
        />
        <Stat
          label="سود محقق ربات‌ها"
          value={<span className="num">{fmtSignedUsd(realized)}</span>}
          tone={realized >= 0 ? "long" : "short"}
          sub={`${faNum(activeBots)} ربات فعال`}
          hint="جمع سود و زیان خالص بسته‌شده همه اشتراک‌ها؛ همان عددی که High-Water Mark روی آن حساب می‌شود."
        />
        <Stat
          label="کیف پول Fuel"
          value={<span className="num">{fmtUsd(account.fuel)}</span>}
          tone={account.fuel < LOW_FUEL_THRESHOLD_USDT ? "warn" : "brand"}
          sub="کارمزد فقط روی سود جدید"
        />
      </div>

      <div className="grid gap-4 xl:grid-cols-[1fr_340px]">
        <Card
          title="بهترین سیگنال‌های همین لحظه"
          subtitle="مرتب‌شده بر اساس نرخ برد واقعی سیگنال‌های مشابه؛ فقط سیگنال‌های قابل اجرا."
          action={
            <Link href="/signals" className="text-xs font-semibold text-brand">
              همه
            </Link>
          }
        >
          <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
            {top.map((a) => (
              <SignalCard key={a.coin.symbol} a={a} />
            ))}
          </div>
        </Card>

        <Card title="نبض بازار">
          <div className="flex flex-col items-center">
            <Gauge value={market.fearGreed.value} label="شاخص ترس و طمع" />
            <div className="-mt-1 text-center">
              <div className="num text-2xl font-extrabold">{faNum(market.fearGreed.value)}</div>
              <div className="text-xs text-muted">
                {market.fearGreed.label} {!market.fearGreedLive && "• نمونه"}
              </div>
            </div>
          </div>
          <div className="mt-4">
            <div className="mb-1.5 flex justify-between text-[11px] text-muted">
              <span>توزیع سیگنال ۲۰۰ کوین</span>
            </div>
            <div className="flex h-2.5 overflow-hidden rounded-full" dir="ltr">
              <div className="bg-long" style={{ width: `${(dist.l / 200) * 100}%` }} />
              <div className="bg-muted/40" style={{ width: `${(dist.n / 200) * 100}%` }} />
              <div className="bg-short" style={{ width: `${(dist.s / 200) * 100}%` }} />
            </div>
            <div className="mt-1.5 flex justify-between text-[11px]">
              <span className="text-long">لانگ {faNum(dist.l)}</span>
              <span className="text-muted">خنثی {faNum(dist.n)}</span>
              <span className="text-short">شورت {faNum(dist.s)}</span>
            </div>
          </div>
          <div className="mt-4 grid grid-cols-2 gap-x-6 gap-y-2 border-t border-line pt-4 text-xs">
            <div>
              <div className="mb-1.5 text-[11px] text-muted">بیشترین رشد</div>
              {movers.slice(0, 3).map((a) => (
                <Link key={a.coin.symbol} href={`/coins/${a.coin.symbol}`} className="flex justify-between py-1 hover:text-brand">
                  <span className="font-semibold">{a.coin.symbol}</span>
                  <span className="num text-long">{fmtPct(a.coin.change24h, 1, true)}</span>
                </Link>
              ))}
            </div>
            <div>
              <div className="mb-1.5 text-[11px] text-muted">بیشترین افت</div>
              {movers
                .slice(-3)
                .reverse()
                .map((a) => (
                  <Link key={a.coin.symbol} href={`/coins/${a.coin.symbol}`} className="flex justify-between py-1 hover:text-brand">
                    <span className="font-semibold">{a.coin.symbol}</span>
                    <span className="num text-short">{fmtPct(a.coin.change24h, 1, true)}</span>
                  </Link>
                ))}
            </div>
          </div>
        </Card>
      </div>

      <div className="grid gap-4 xl:grid-cols-[1fr_380px]">
        <Card
          title="پوزیشن‌های باز ربات‌ها"
          action={
            <Link href="/portfolio" className="text-xs font-semibold text-brand">
              مدیریت
            </Link>
          }
          pad={false}
        >
          {account.positions.length === 0 ? (
            <div className="p-5 pt-0 text-sm text-muted">پوزیشن بازی ندارید.</div>
          ) : (
            <div className="divide-y divide-line/60">
              {account.positions.map((p) => {
                const price = prices[p.symbol] ?? p.entry;
                const { pnl, pct } = positionPnl(p, price);
                return (
                  <div key={p.id} className="flex items-center gap-3 px-4 py-3 sm:px-5">
                    <CoinIcon symbol={p.symbol} size={30} />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5 text-sm font-bold">
                        {p.symbol} <DirectionBadge d={p.side} />
                        <Badge>{faNum(p.leverage)}x</Badge>
                      </div>
                      <div className="num mt-0.5 text-[11px] text-muted">
                        ورود {fmtPrice(p.entry)} ← فعلی {fmtPrice(price)}
                      </div>
                    </div>
                    <div className="text-left">
                      <div className={cx("num text-sm font-bold", pnl >= 0 ? "text-long" : "text-short")}>{fmtSignedUsd(pnl)}</div>
                      <div className={cx("num text-[11px]", pnl >= 0 ? "text-long" : "text-short")}>{fmtPct(pct, 1, true)}</div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </Card>

        <Card title="رویدادها" subtitle="همین رویدادها به تلگرام هم فرستاده می‌شوند.">
          <ol className="space-y-3">
            {account.activity.slice(0, 6).map((e) => (
              <li key={e.id} className="flex gap-3">
                <span
                  className={cx(
                    "mt-1.5 h-2 w-2 shrink-0 rounded-full",
                    e.tone === "long" ? "bg-long" : e.tone === "short" ? "bg-short" : e.tone === "warn" ? "bg-warn" : "bg-brand"
                  )}
                />
                <div className="min-w-0 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-ink">{e.title}</span>
                    <span className="shrink-0 text-[10px] text-muted">{fmtRelative(e.at)}</span>
                  </div>
                  <p className="mt-0.5 leading-5 text-muted">{e.body}</p>
                </div>
              </li>
            ))}
          </ol>
        </Card>
      </div>

      <div className="grid gap-3 sm:grid-cols-3">
        <Link href="/copy" className="card flex items-center gap-3 p-4 transition hover:border-brand/40">
          <span className="grid h-10 w-10 place-items-center rounded-xl bg-brand/10 text-brand">
            <Bot size={20} />
          </span>
          <span className="text-sm">
            <b className="block">Auto-Bot سیستم</b>
            <span className="text-xs text-muted">اجرای خودکار سیگنال‌ها • کارمزد ۱۵٪ سود جدید</span>
          </span>
        </Link>
        <Link href="/copy" className="card flex items-center gap-3 p-4 transition hover:border-brand/40">
          <span className="grid h-10 w-10 place-items-center rounded-xl bg-info/10 text-info">
            <Users size={20} />
          </span>
          <span className="text-sm">
            <b className="block">تریدرهای مرجع</b>
            <span className="text-xs text-muted">عملکرد تأییدشده از روی صرافی</span>
          </span>
        </Link>
        <Link href="/exchanges" className="card flex items-center gap-3 p-4 transition hover:border-brand/40">
          <span className="grid h-10 w-10 place-items-center rounded-xl bg-long/10 text-long">
            <ShieldCheck size={20} />
          </span>
          <span className="text-sm">
            <b className="block">پول در صرافی خودتان</b>
            <span className="text-xs text-muted">کلید بدون دسترسی برداشت</span>
          </span>
        </Link>
      </div>
      <p className="flex items-center gap-1.5 text-[11px] text-muted">
        <Wallet size={12} /> اعداد حساب نمایشی‌اند و در مرورگر شما نگه داشته می‌شوند.
      </p>
    </div>
  );
}
