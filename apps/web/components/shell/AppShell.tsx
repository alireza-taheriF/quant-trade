"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import React, { useEffect, useMemo, useState } from "react";
import type { LucideIcon } from "lucide-react";
import {
  Activity,
  Bot,
  Briefcase,
  FlaskConical,
  Fuel,
  LayoutDashboard,
  Moon,
  Plug,
  RefreshCw,
  Send,
  Settings,
  Siren,
  Sun,
  Target,
  Users,
} from "lucide-react";
import { Logo } from "./Logo";
import { PanicDialog } from "./PanicDialog";
import { useStore } from "../../lib/store";
import { useCoins } from "../../lib/hooks";
import { cx, faNum, fmtRelative, fmtUsd } from "../../lib/format";
import { LOW_FUEL_THRESHOLD_USDT } from "../../lib/fees";

const NAV = [
  { href: "/dashboard", label: "داشبورد", icon: LayoutDashboard },
  { href: "/planner", label: "برنامه سرمایه", icon: Target },
  { href: "/signals", label: "سیگنال‌ها", icon: Activity },
  { href: "/studio", label: "استودیو استراتژی", icon: FlaskConical },
  { href: "/copy", label: "کپی‌ترید", icon: Users },
  { href: "/portfolio", label: "ربات‌ها و پوزیشن‌ها", icon: Briefcase },
  { href: "/paper", label: "معامله کاغذی", icon: FlaskConical },
  { href: "/wallet", label: "کیف پول کارمزد", icon: Fuel },
];
const NAV2 = [
  { href: "/exchanges", label: "اتصال صرافی", icon: Plug },
  { href: "/telegram", label: "ربات تلگرام", icon: Send },
  { href: "/settings", label: "تنظیمات", icon: Settings },
];
const MOBILE = [
  { href: "/dashboard", label: "خانه", icon: LayoutDashboard },
  { href: "/planner", label: "برنامه", icon: Target },
  { href: "/copy", label: "کپی", icon: Users },
  { href: "/portfolio", label: "ربات‌ها", icon: Bot },
  { href: "/wallet", label: "کیف پول", icon: Fuel },
];

export function AppShell({ children }: { children: React.ReactNode }) {
  const path = usePathname();
  const { account, market, marketLoading, refreshMarket, theme, setTheme, update, ready, mode, session } = useStore();

  // حالت زنده بدون نشست: به صفحه ورود
  useEffect(() => {
    if (ready && mode === "live" && !session) window.location.href = "/login";
  }, [ready, mode, session]);
  const coins = useCoins();
  const [panic, setPanic] = useState(false);

  // پوزیشن‌های نمونه بدون قیمت ورود: یک بار با قیمت فعلی و سطوح موتور تحلیل مقداردهی می‌شوند.
  useEffect(() => {
    if (!ready || marketLoading || mode !== "demo") return;
    if (!account.positions.some((p) => p.entry === 0)) return;
    update((a) => ({
      ...a,
      positions: a.positions.map((p) => {
        if (p.entry !== 0) return p;
        const coin = coins.find((c) => c.symbol === p.symbol);
        if (!coin) return p;
        const dir = p.side === "LONG" ? 1 : -1;
        const entry = coin.price * (1 - dir * 0.011);
        const step = coin.atr;
        return { ...p, entry, stopLoss: entry - dir * 1.5 * step, takeProfit: entry + dir * 3 * step };
      }),
    }));
  }, [ready, marketLoading, account.positions, coins, update]);

  const isActive = (href: string) => path === href || path.startsWith(href + "/");
  const lowFuel = account.fuel < LOW_FUEL_THRESHOLD_USDT;
  const openCount = account.positions.length;

  const statusText = useMemo(() => {
    if (market.source === "live") return `قیمت زنده • ${fmtRelative(market.updatedAt)}`;
    return "داده نمونه • اتصال زنده برقرار نیست";
  }, [market]);

  return (
    <div className="min-h-screen lg:pr-[248px]">
      {/* سایدبار دسکتاپ */}
      <aside className="fixed inset-y-0 right-0 z-40 hidden w-[248px] flex-col border-l border-line bg-surface/80 px-3 py-4 backdrop-blur-xl lg:flex">
        <div className="px-2 pb-5">
          <Logo href="/dashboard" />
        </div>
        <nav className="flex flex-1 flex-col gap-0.5 overflow-y-auto">
          {NAV.map((n) => (
            <NavItem key={n.href} {...n} active={isActive(n.href)} badge={n.href === "/portfolio" && openCount ? faNum(openCount) : undefined} />
          ))}
          <div className="my-3 border-t border-line" />
          {NAV2.map((n) => (
            <NavItem
              key={n.href}
              {...n}
              active={isActive(n.href)}
              dot={(n.href === "/telegram" && !account.telegram.linked) || (n.href === "/exchanges" && account.exchanges.length === 0)}
            />
          ))}
        </nav>
        <div className="mt-3 space-y-2">
          <Link
            href="/wallet"
            className={cx(
              "flex items-center justify-between rounded-xl border px-3 py-2.5 text-xs transition hover:border-brand/50",
              lowFuel ? "border-warn/40 bg-warn/10" : "border-line bg-surface-2"
            )}
          >
            <span className="flex items-center gap-2 text-muted">
              <Fuel size={15} className={lowFuel ? "text-warn" : "text-brand"} />
              موجودی Fuel
            </span>
            <span className="num font-bold">{fmtUsd(account.fuel)}</span>
          </Link>
          <button
            onClick={() => setPanic(true)}
            className="flex w-full items-center justify-center gap-2 rounded-xl border border-short/40 bg-short/10 py-2.5 text-xs font-bold text-short transition hover:bg-short hover:text-white"
          >
            <Siren size={15} />
            توقف اضطراری (Panic Close)
          </button>
        </div>
      </aside>

      {/* نوار بالا */}
      <header className="sticky top-0 z-30 border-b border-line bg-bg/80 backdrop-blur-xl">
        <div className="mx-auto flex h-14 max-w-[1400px] items-center gap-3 px-4 sm:px-6">
          <div className="lg:hidden">
            <Logo href="/dashboard" compact />
          </div>
          <button
            onClick={refreshMarket}
            className="flex min-w-0 items-center gap-2 rounded-full border border-line bg-surface px-3 py-1.5 text-[11px] text-muted transition hover:text-ink"
            title="به‌روزرسانی قیمت‌ها"
          >
            <span className={cx("h-2 w-2 shrink-0 rounded-full", market.source === "live" ? "bg-long animate-pulse2" : "bg-warn")} />
            <span className="truncate">{statusText}</span>
            <RefreshCw size={12} className={cx("shrink-0", marketLoading && "animate-spin")} />
          </button>
          <div className="hidden items-center gap-2 rounded-full border border-line bg-surface px-3 py-1.5 text-[11px] sm:flex">
            <span className="text-muted">ترس و طمع</span>
            <span className="num font-bold">{faNum(market.fearGreed.value)}</span>
            <span className={market.fearGreed.value < 45 ? "text-short" : market.fearGreed.value > 55 ? "text-long" : "text-muted"}>
              {market.fearGreed.label}
            </span>
          </div>
          <div className="flex-1" />
          <button
            onClick={() => setPanic(true)}
            className="grid h-9 w-9 place-items-center rounded-xl border border-short/40 bg-short/10 text-short lg:hidden"
            aria-label="توقف اضطراری"
          >
            <Siren size={17} />
          </button>
          <button
            onClick={() => setTheme(theme === "dark" ? "light" : "dark")}
            className="grid h-9 w-9 place-items-center rounded-xl border border-line bg-surface text-muted transition hover:text-ink"
            aria-label="تغییر تم"
          >
            {theme === "dark" ? <Sun size={17} /> : <Moon size={17} />}
          </button>
          <Link href="/settings" className="flex items-center gap-2 rounded-xl border border-line bg-surface py-1 pl-1 pr-3 text-xs">
            <span className="hidden font-semibold sm:inline">{account.name}</span>
            <span
              className={cx(
                "rounded-lg px-2 py-1 text-[10px] font-extrabold",
                account.plan === "PRO" ? "bg-brand text-brand-ink" : "bg-surface-2 text-muted"
              )}
            >
              {account.plan === "PRO" ? "PRO" : "رایگان"}
            </span>
          </Link>
        </div>
      </header>

      <main className="mx-auto max-w-[1400px] px-4 pb-28 pt-5 sm:px-6 lg:pb-12">
        {ready && !(mode === "live" && !session) ? (
          children
        ) : (
          <div className="space-y-4" aria-busy="true">
            <div className="h-8 w-56 animate-pulse rounded-xl bg-surface-2" />
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
              {[0, 1, 2, 3].map((i) => (
                <div key={i} className="h-24 animate-pulse rounded-2xl bg-surface-2" />
              ))}
            </div>
            <div className="h-72 animate-pulse rounded-2xl bg-surface-2" />
          </div>
        )}
      </main>

      {/* ناوبری موبایل */}
      <nav className="fixed inset-x-0 bottom-0 z-40 border-t border-line bg-surface/90 pb-[env(safe-area-inset-bottom)] backdrop-blur-xl lg:hidden">
        <div className="grid grid-cols-5">
          {MOBILE.map((n) => {
            const Icon = n.icon;
            const active = isActive(n.href);
            return (
              <Link key={n.href} href={n.href} className={cx("flex flex-col items-center gap-1 py-2.5 text-[10px] font-semibold", active ? "text-brand" : "text-muted")}>
                <Icon size={20} strokeWidth={active ? 2.4 : 1.8} />
                {n.label}
              </Link>
            );
          })}
        </div>
      </nav>

      <PanicDialog open={panic} onClose={() => setPanic(false)} />
    </div>
  );
}

function NavItem({
  href,
  label,
  icon: Icon,
  active,
  badge,
  dot,
}: {
  href: string;
  label: string;
  icon: LucideIcon;
  active: boolean;
  badge?: string;
  dot?: boolean;
}) {
  return (
    <Link
      href={href}
      className={cx(
        "group flex items-center gap-3 rounded-xl px-3 py-2.5 text-[13px] font-semibold transition",
        active ? "bg-brand/10 text-brand" : "text-muted hover:bg-surface-2 hover:text-ink"
      )}
    >
      <Icon size={18} strokeWidth={active ? 2.3 : 1.8} />
      <span className="flex-1">{label}</span>
      {badge && <span className="rounded-md bg-brand/15 px-1.5 py-0.5 text-[10px] text-brand">{badge}</span>}
      {dot && <span className="h-2 w-2 rounded-full bg-warn" />}
    </Link>
  );
}
