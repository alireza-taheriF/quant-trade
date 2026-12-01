"use client";

/**
 * وضعیت سمت کاربر. تا وقتی API حساب (users, exchange_api_keys, copy_subscriptions,
 * fuel_wallets و ...) به وب وصل نشده، حساب نمایشی در localStorage نگه داشته می‌شود.
 * تسویه کارمزد همان منطق settle_trade/hwm.ts را اجرا می‌کند تا رفتار واقعی دیده شود.
 */
import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { settleTradeWithHwm, type CopySourceType } from "./fees";
import type { Horizon, Weights } from "./engine";
import type { ExchangeId } from "./masters";
import { SAMPLE_SNAPSHOT, type MarketSnapshot } from "./universe";

export interface ExchangeConn {
  id: string;
  exchange: ExchangeId;
  label: string;
  keyMask: string;
  isSubAccount: boolean;
  ipWhitelist: boolean;
  balanceUsdt: number;
  connectedAt: number;
}

export type SubStatus = "ACTIVE" | "PAUSED_RISK" | "PAUSED_LOW_FUEL" | "STOPPED";

export interface Subscription {
  id: string;
  source: CopySourceType;
  masterId?: string;
  strategyId?: string;
  name: string;
  exchangeId: string;
  market: "SPOT" | "FUTURES";
  allocationPct: number;
  dailyStopPct: number;
  maxSlippagePct: number;
  maxLeverage: number;
  minConfidence: number;
  status: SubStatus;
  cumulativePnl: number;
  hwm: number;
  feesPaid: number;
  createdAt: number;
}

export interface Position {
  id: string;
  subId: string;
  symbol: string;
  side: "LONG" | "SHORT";
  market: "SPOT" | "FUTURES";
  entry: number;
  marginUsd: number;
  leverage: number;
  stopLoss: number;
  takeProfit: number;
  openedAt: number;
}

export interface FuelTx {
  id: string;
  kind: "DEPOSIT" | "FEE" | "PRO";
  amount: number;
  at: number;
  note: string;
  ref?: string;
}

export interface SavedStrategy {
  id: string;
  name: string;
  horizon: Horizon;
  weights: Weights;
  entry: number;
  exit: number;
  allowShort: boolean;
  createdAt: number;
  returnPct: number;
  winRate: number;
  maxDd: number;
}

export interface ActivityItem {
  id: string;
  at: number;
  tone: "long" | "short" | "warn" | "info" | "brand";
  title: string;
  body: string;
}

export interface TelegramState {
  linked: boolean;
  username?: string;
  token: string;
  prefs: { signals: boolean; minConfidence: number; trades: boolean; risk: boolean; daily: boolean };
}

export interface Account {
  version: number;
  name: string;
  plan: "FREE" | "PRO";
  proUntil?: number;
  fuel: number;
  fuelTx: FuelTx[];
  exchanges: ExchangeConn[];
  subs: Subscription[];
  positions: Position[];
  strategies: SavedStrategy[];
  activeStrategyId?: string;
  telegram: TelegramState;
  activity: ActivityItem[];
  watchlist: string[];
  defaultHorizon: Horizon;
}

const KEY = "qt.account.v2";
const uid = () => Math.random().toString(36).slice(2, 10);
const HOUR = 3600_000;

function seedAccount(): Account {
  const now = Date.now();
  return {
    version: 2,
    name: "کاربر نمایشی",
    plan: "FREE",
    fuel: 42.5,
    fuelTx: [
      { id: uid(), kind: "DEPOSIT", amount: 50, at: now - 9 * 24 * HOUR, note: "واریز USDT شبکه TRC20", ref: "a3f9…c21e" },
      { id: uid(), kind: "FEE", amount: -7.5, at: now - 3 * 24 * HOUR, note: "کارمزد HWM — کپی آریا سوئینگ" },
    ],
    exchanges: [
      {
        id: "ex-1",
        exchange: "COINEX",
        label: "ساب‌اکانت کپی",
        keyMask: "CX7F••••••••Q2LM",
        isSubAccount: true,
        ipWhitelist: true,
        balanceUsdt: 1850,
        connectedAt: now - 12 * 24 * HOUR,
      },
    ],
    subs: [
      {
        id: "sub-1",
        source: "MASTER",
        masterId: "arya-swing",
        name: "آریا سوئینگ",
        exchangeId: "ex-1",
        market: "FUTURES",
        allocationPct: 30,
        dailyStopPct: 5,
        maxSlippagePct: 0.5,
        maxLeverage: 5,
        minConfidence: 0,
        status: "ACTIVE",
        cumulativePnl: 37.5,
        hwm: 37.5,
        feesPaid: 7.5,
        createdAt: now - 11 * 24 * HOUR,
      },
    ],
    positions: [
      { id: uid(), subId: "sub-1", symbol: "SOL", side: "LONG", market: "FUTURES", entry: 0, marginUsd: 120, leverage: 3, stopLoss: 0, takeProfit: 0, openedAt: now - 7 * HOUR },
      { id: uid(), subId: "sub-1", symbol: "LINK", side: "LONG", market: "FUTURES", entry: 0, marginUsd: 90, leverage: 3, stopLoss: 0, takeProfit: 0, openedAt: now - 19 * HOUR },
      { id: uid(), subId: "sub-1", symbol: "DOGE", side: "SHORT", market: "FUTURES", entry: 0, marginUsd: 60, leverage: 2, stopLoss: 0, takeProfit: 0, openedAt: now - 3 * HOUR },
    ],
    strategies: [],
    telegram: {
      linked: false,
      token: uid() + uid(),
      prefs: { signals: true, minConfidence: 70, trades: true, risk: true, daily: false },
    },
    activity: [
      { id: uid(), at: now - 3 * HOUR, tone: "short", title: "پوزیشن جدید DOGE شورت", body: "کپی از آریا سوئینگ • مارجین ۶۰$ • اهرم ۲x" },
      { id: uid(), at: now - 7 * HOUR, tone: "long", title: "پوزیشن جدید SOL لانگ", body: "کپی از آریا سوئینگ • مارجین ۱۲۰$ • اهرم ۳x" },
      { id: uid(), at: now - 3 * 24 * HOUR, tone: "brand", title: "تسویه کارمزد HWM", body: "سود جدید ۳۷٫۵$ بالای سقف قبلی • کارمزد ۷٫۵$ (۲۰٪)" },
    ],
    watchlist: ["BTC", "ETH", "SOL", "HYPE", "SUI"],
    defaultHorizon: "SHORT_TERM",
  };
}

interface StoreValue {
  ready: boolean;
  account: Account;
  market: MarketSnapshot;
  marketLoading: boolean;
  refreshMarket: () => void;
  update: (fn: (a: Account) => Account) => void;
  log: (item: Omit<ActivityItem, "id" | "at">) => void;
  reset: () => void;
  /** بستن پوزیشن با قیمت فعلی و اجرای تسویه HWM روی اشتراکش */
  closePosition: (id: string, exitPrice: number, reason: string) => void;
  toast: (msg: string, tone?: "ok" | "warn" | "err") => void;
  toasts: { id: string; msg: string; tone: "ok" | "warn" | "err" }[];
  theme: "dark" | "light";
  setTheme: (t: "dark" | "light") => void;
}

const Ctx = createContext<StoreValue | null>(null);

export function positionPnl(p: Position, price: number): { pnl: number; pct: number } {
  if (!(p.entry > 0) || !(price > 0)) return { pnl: 0, pct: 0 };
  const dir = p.side === "LONG" ? 1 : -1;
  const move = (dir * (price - p.entry)) / p.entry;
  const size = p.marginUsd * p.leverage;
  const fees = size * 0.0005 * 2;
  const pnl = size * move - fees;
  return { pnl, pct: (pnl / p.marginUsd) * 100 };
}

export function StoreProvider({ children }: { children: React.ReactNode }) {
  const [account, setAccount] = useState<Account>(seedAccount);
  const [ready, setReady] = useState(false);
  const [market, setMarket] = useState<MarketSnapshot>(SAMPLE_SNAPSHOT);
  const [marketLoading, setMarketLoading] = useState(true);
  const [toasts, setToasts] = useState<StoreValue["toasts"]>([]);
  const [theme, setThemeState] = useState<"dark" | "light">("dark");
  const accountRef = useRef(account);
  accountRef.current = account;

  useEffect(() => {
    try {
      const raw = localStorage.getItem(KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as Account;
        if (parsed.version === 2) setAccount(parsed);
      }
    } catch {
      /* حساب نمایشی پیش‌فرض */
    }
    const t = document.documentElement.dataset.theme === "light" ? "light" : "dark";
    setThemeState(t);
    setReady(true);
  }, []);

  useEffect(() => {
    if (!ready) return;
    try {
      localStorage.setItem(KEY, JSON.stringify(account));
    } catch {
      /* مرورگر خصوصی */
    }
  }, [account, ready]);

  const refreshMarket = useCallback(() => {
    setMarketLoading(true);
    fetch("/api/market", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : Promise.reject(r.status)))
      .then((snap: MarketSnapshot) => setMarket(snap))
      .catch(() => setMarket((m) => m))
      .finally(() => setMarketLoading(false));
  }, []);

  useEffect(() => {
    refreshMarket();
    const t = setInterval(refreshMarket, 60_000);
    return () => clearInterval(t);
  }, [refreshMarket]);

  const update = useCallback((fn: (a: Account) => Account) => setAccount((a) => fn(a)), []);

  const log = useCallback(
    (item: Omit<ActivityItem, "id" | "at">) =>
      setAccount((a) => ({ ...a, activity: [{ ...item, id: uid(), at: Date.now() }, ...a.activity].slice(0, 60) })),
    []
  );

  const toast = useCallback((msg: string, tone: "ok" | "warn" | "err" = "ok") => {
    const id = uid();
    setToasts((t) => [...t, { id, msg, tone }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 4200);
  }, []);

  const closePosition = useCallback((id: string, exitPrice: number, reason: string) => {
    setAccount((a) => {
      const p = a.positions.find((x) => x.id === id);
      if (!p) return a;
      const { pnl } = positionPnl(p, exitPrice);
      const sub = a.subs.find((s) => s.id === p.subId);
      let fuel = a.fuel;
      let subs = a.subs;
      const fuelTx = [...a.fuelTx];
      const activity = [...a.activity];
      if (sub) {
        const r = settleTradeWithHwm({
          hwm: { cumulativePnlUsdt: sub.cumulativePnl, highWaterMarkUsdt: sub.hwm },
          followerFuelBalanceUsdt: fuel,
          tradeNetPnlUsdt: Math.round(pnl * 100) / 100,
          sourceType: sub.source,
        });
        fuel = r.followerFuelBalanceUsdt;
        if (r.totalFeeUsdt > 0) {
          fuelTx.unshift({ id: uid(), kind: "FEE", amount: -r.totalFeeUsdt, at: Date.now(), note: `کارمزد HWM — ${sub.name} (${p.symbol})` });
        }
        subs = a.subs.map((s) =>
          s.id === sub.id
            ? {
                ...s,
                cumulativePnl: r.updatedHwm.cumulativePnlUsdt,
                hwm: r.updatedHwm.highWaterMarkUsdt,
                feesPaid: s.feesPaid + r.totalFeeUsdt,
                status: r.shouldPauseNewTrades && s.status === "ACTIVE" ? "PAUSED_LOW_FUEL" : s.status,
              }
            : s
        );
        activity.unshift({
          id: uid(),
          at: Date.now(),
          tone: pnl >= 0 ? "long" : "short",
          title: `بسته شد: ${p.symbol} ${p.side === "LONG" ? "لانگ" : "شورت"}`,
          body: `${reason} • سود/زیان خالص ${pnl >= 0 ? "+" : "−"}${Math.abs(pnl).toFixed(2)}$${r.totalFeeUsdt > 0 ? ` • کارمزد HWM ${r.totalFeeUsdt.toFixed(2)}$` : " • بدون کارمزد (زیر سقف تاریخی)"}`,
        });
      }
      return { ...a, fuel, subs, fuelTx, activity: activity.slice(0, 60), positions: a.positions.filter((x) => x.id !== id) };
    });
  }, []);

  const reset = useCallback(() => {
    const fresh = seedAccount();
    setAccount(fresh);
  }, []);

  const setTheme = useCallback((t: "dark" | "light") => {
    setThemeState(t);
    document.documentElement.dataset.theme = t;
    try {
      localStorage.setItem("qt.theme", t);
    } catch {
      /* ignore */
    }
  }, []);

  const value = useMemo<StoreValue>(
    () => ({ ready, account, market, marketLoading, refreshMarket, update, log, reset, closePosition, toast, toasts, theme, setTheme }),
    [ready, account, market, marketLoading, refreshMarket, update, log, reset, closePosition, toast, toasts, theme, setTheme]
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useStore(): StoreValue {
  const v = useContext(Ctx);
  if (!v) throw new Error("useStore outside StoreProvider");
  return v;
}

export { uid };
