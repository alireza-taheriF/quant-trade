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
  /** حالت زنده: execution-engine نبود مجوز برداشت را تأیید کرده است */
  verified?: boolean;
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
  /** فاز ۲ — فقط حالت زنده: بودجه پله‌ای، حالت اجرا و دلیل توقف (مثلاً KILL_SWITCH: …) */
  budget?: number;
  execMode?: "LIVE" | "PAPER";
  pausedReason?: string | null;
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
        exchange: "BINGX",
        label: "ساب‌اکانت کپی",
        keyMask: "BX7F••••••••Q2LM",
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

export type Mode = "loading" | "demo" | "live";

export interface SessionInfo {
  email: string;
  fullName: string | null;
  plan: "FREE" | "PRO";
  totpEnabled: boolean;
}

export interface ActResult {
  ok: boolean;
  error?: string;
  data?: Record<string, unknown>;
}

/** پیام فارسی خطاهای سرور */
export const ERROR_FA: Record<string, string> = {
  use_resume_bot: "این ربات با Kill Switch متوقف شده؛ از دکمه «ادامه دستی» استفاده کنید.",
  open_positions_remain: "هنوز پوزیشن باز از این ربات مانده؛ اول بسته شود.",
  skips_a_stage: "بودجه فقط یک پله در هر بار بالا می‌رود (۱۰۰۰ → ۲۵۰۰ → ۵۰۰۰).",
  account_too_small: "موجودی حساب برای این پله کافی نیست.",
  bot_paused: "افزایش بودجه فقط برای ربات فعال ممکن است.",
  not_a_stage: "پله نامعتبر.",
  confirm_required: "تأیید لازم است.",
  exchange_not_verified: "کلید این صرافی هنوز تأیید امنیتی نشده است.",
  sub_account_required: "کپی‌ترید فقط روی ساب‌اکانت اختصاصی فعال می‌شود.",
  low_fuel: "موجودی Fuel کافی نیست.",
  exchange_exists: "برای این صرافی قبلاً کلید ثبت شده است.",
  bad_key: "کلید یا Secret نامعتبر است.",
  strategy_in_use: "این استراتژی در یک ربات فعال استفاده می‌شود.",
  unauthenticated: "نشست شما منقضی شده؛ دوباره وارد شوید.",
  bad_origin: "درخواست از مبدأ نامعتبر.",
  network: "ارتباط با سرور برقرار نشد.",
};

interface StoreValue {
  ready: boolean;
  mode: Mode;
  session: SessionInfo | null;
  /** همه تغییرات حساب از این مسیر: در حالت زنده به سرور می‌رود، در حالت نمایشی محلی اجرا می‌شود */
  act: (action: string, payload?: Record<string, unknown>) => Promise<ActResult>;
  refreshAccount: () => Promise<void>;
  logout: () => Promise<void>;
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
  const [mode, setMode] = useState<Mode>("loading");
  const [session, setSession] = useState<SessionInfo | null>(null);
  const [market, setMarket] = useState<MarketSnapshot>(SAMPLE_SNAPSHOT);
  const [marketLoading, setMarketLoading] = useState(true);
  const [toasts, setToasts] = useState<StoreValue["toasts"]>([]);
  const [theme, setThemeState] = useState<"dark" | "light">("dark");
  const accountRef = useRef(account);
  accountRef.current = account;

  const localWatchlist = (): string[] | null => {
    try {
      const raw = localStorage.getItem(KEY + ".watch");
      return raw ? (JSON.parse(raw) as string[]) : null;
    } catch {
      return null;
    }
  };

  // آخرین واچ‌لیستی که سرور تأیید کرده؛ تغییرات محلی با آن مقایسه و همگام می‌شوند
  const syncedWatch = useRef<string[] | null>(null);

  const refreshAccount = useCallback(async () => {
    const r = await fetch("/api/account", { cache: "no-store" });
    if (!r.ok) return;
    const acc = (await r.json()) as Account;
    let watch = localWatchlist();
    try {
      const w = await fetch("/api/watchlist", { cache: "no-store" });
      if (w.ok) {
        const j = (await w.json()) as { lists: { symbols: string[] }[] };
        const server = j.lists[0]?.symbols ?? [];
        // اولین ورود بعد از این نسخه: واچ‌لیست قدیمی مرورگر به سرور منتقل می‌شود
        if (server.length === 0 && watch && watch.length) {
          await fetch("/api/watchlist", {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({ action: "setAll", symbols: watch }),
          });
        } else {
          watch = server;
        }
        syncedWatch.current = watch ?? [];
      }
    } catch {
      /* سرور واچ‌لیست در دسترس نیست؛ نسخه مرورگر نگه داشته می‌شود */
    }
    setAccount((prev) => ({ ...acc, watchlist: watch ?? prev.watchlist }));
  }, []);

  useEffect(() => {
    const t = document.documentElement.dataset.theme === "light" ? "light" : "dark";
    setThemeState(t);
    (async () => {
      let m: Mode = "demo";
      try {
        const r = await fetch("/api/auth/session", { cache: "no-store" });
        const j = (await r.json()) as { mode: "demo" | "live"; user?: SessionInfo | null; mfaPending?: boolean };
        m = j.mode === "live" ? "live" : "demo";
        if (m === "live" && j.user && !j.mfaPending) {
          setSession(j.user);
          await refreshAccount();
        }
      } catch {
        m = "demo";
      }
      if (m === "demo") {
        try {
          const raw = localStorage.getItem(KEY);
          if (raw) {
            const parsed = JSON.parse(raw) as Account;
            if (parsed.version === 2) setAccount(parsed);
          }
        } catch {
          /* حساب نمایشی پیش‌فرض */
        }
      }
      setMode(m);
      setReady(true);
    })();
  }, [refreshAccount]);

  // حالت زنده: هر تغییر واچ‌لیست (از هر صفحه‌ای) با تأخیر کوتاه روی سرور ذخیره می‌شود
  useEffect(() => {
    if (!ready || mode !== "live" || !syncedWatch.current) return;
    const cur = account.watchlist;
    const prev = syncedWatch.current;
    if (cur.length === prev.length && cur.every((x, i) => x === prev[i])) return;
    const t = setTimeout(async () => {
      try {
        const r = await fetch("/api/watchlist", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ action: "setAll", symbols: cur }),
        });
        if (r.ok) syncedWatch.current = cur;
      } catch {
        /* دور بعد دوباره تلاش می‌شود */
      }
    }, 400);
    return () => clearTimeout(t);
  }, [account.watchlist, ready, mode]);

  useEffect(() => {
    if (!ready) return;
    try {
      if (mode === "demo") localStorage.setItem(KEY, JSON.stringify(account));
      else localStorage.setItem(KEY + ".watch", JSON.stringify(account.watchlist));
    } catch {
      /* مرورگر خصوصی */
    }
  }, [account, ready, mode]);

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

  const act = useCallback(
    async (action: string, payload: Record<string, unknown> = {}): Promise<ActResult> => {
      if (mode === "live") {
        try {
          const r = await fetch("/api/account", {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({ action, ...payload }),
          });
          const j = (await r.json().catch(() => ({}))) as { error?: string; account?: Account } & Record<string, unknown>;
          if (!r.ok) return { ok: false, error: j.error ?? `http_${r.status}` };
          if (j.account) setAccount((prev) => ({ ...(j.account as Account), watchlist: prev.watchlist }));
          return { ok: true, data: j };
        } catch {
          return { ok: false, error: "network" };
        }
      }
      const { next, result } = demoAct(action, payload, accountRef.current);
      if (next !== accountRef.current) {
        accountRef.current = next;
        setAccount(next);
      }
      return result;
    },
    [mode]
  );

  const logout = useCallback(async () => {
    await fetch("/api/auth/session", { method: "DELETE" }).catch(() => undefined);
    setSession(null);
    window.location.href = "/login";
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
    () => ({ ready, mode, session, act, refreshAccount, logout, account, market, marketLoading, refreshMarket, update, log, reset, closePosition, toast, toasts, theme, setTheme }),
    [ready, mode, session, act, refreshAccount, logout, account, market, marketLoading, refreshMarket, update, log, reset, closePosition, toast, toasts, theme, setTheme]
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useStore(): StoreValue {
  const v = useContext(Ctx);
  if (!v) throw new Error("useStore outside StoreProvider");
  return v;
}

export { uid };

/* ───────────── حالت نمایشی: همان عملیات سرور، محلی ───────────── */
function demoAct(action: string, p: Record<string, unknown>, a: Account): { next: Account; result: ActResult } {
  const now = Date.now();
  const logItem = (tone: ActivityItem["tone"], title: string, body: string): ActivityItem => ({ id: uid(), at: now, tone, title, body });
  let result: ActResult = { ok: true };
  const next = ((): Account => {
    switch (action) {
      case "addExchange": {
        const conn = p.conn as ExchangeConn;
        if (a.exchanges.some((e) => e.exchange === conn.exchange)) {
          result = { ok: false, error: "exchange_exists" };
          return a;
        }
        return { ...a, exchanges: [...a.exchanges, { ...conn, verified: true }], activity: [logItem("brand", `${conn.exchange} متصل شد`, `${conn.label} • برداشت بسته`), ...a.activity] };
      }
      case "removeExchange":
        return {
          ...a,
          exchanges: a.exchanges.filter((x) => x.id !== p.id),
          subs: a.subs.map((s) => (s.exchangeId === p.id ? { ...s, status: "STOPPED" as SubStatus } : s)),
        };
      case "createSub": {
        const sub = p.sub as Subscription;
        if (a.fuel < 10) {
          result = { ok: false, error: "low_fuel" };
          return a;
        }
        return { ...a, subs: [sub, ...a.subs], activity: [logItem("brand", `ربات فعال شد: ${sub.name}`, `تخصیص ${sub.allocationPct}٪ • توقف روزانه ${sub.dailyStopPct}٪`), ...a.activity] };
      }
      case "updateSub": {
        const { id, ...rest } = p as { id: string } & Partial<Subscription>;
        if (rest.status === "ACTIVE" && a.fuel <= 0) {
          result = { ok: false, error: "low_fuel" };
          return a;
        }
        return { ...a, subs: a.subs.map((s) => (s.id === id ? { ...s, ...rest } : s)) };
      }
      case "saveStrategy": {
        const st = p.strategy as SavedStrategy;
        result = { ok: true, data: { id: st.id } };
        return { ...a, strategies: [st, ...a.strategies] };
      }
      case "deleteStrategy":
        if (a.subs.some((s) => s.strategyId === p.id && s.status !== "STOPPED")) {
          result = { ok: false, error: "strategy_in_use" };
          return a;
        }
        return { ...a, strategies: a.strategies.filter((x) => x.id !== p.id), activeStrategyId: a.activeStrategyId === p.id ? undefined : a.activeStrategyId };
      case "telegramPrefs":
        return { ...a, telegram: { ...a.telegram, prefs: { ...a.telegram.prefs, ...(p.prefs as object) } } };
      case "telegramUnlink":
        return { ...a, telegram: { ...a.telegram, linked: false, username: undefined, token: uid() + uid() } };
      case "settings":
        return {
          ...a,
          name: typeof p.fullName === "string" && p.fullName.trim() ? p.fullName.trim() : a.name,
          defaultHorizon: (p.defaultHorizon as Horizon) ?? a.defaultHorizon,
        };
      case "panic":
        return {
          ...a,
          subs: p.pauseBots === false ? a.subs : a.subs.map((s) => (s.status === "ACTIVE" ? { ...s, status: "PAUSED_RISK" as SubStatus } : s)),
        };
      default:
        result = { ok: false, error: "unknown_action" };
        return a;
    }
  })();
  return { next, result };
}
