import "server-only";
import { db } from "./db";
import type { Account } from "../store";

const num = (v: unknown) => (v === null || v === undefined ? 0 : Number(v));
const ts = (v: unknown) => (v ? new Date(v as string).getTime() : 0);

/** حساب کاربر به همان شکلی که store وب انتظار دارد، از جدول‌های واقعی. */
export async function loadAccount(userId: string): Promise<Omit<Account, "watchlist">> {
  const q = (sql: string, p: unknown[] = [userId]) => db().query(sql, p).then((r) => r.rows);
  const [user, wallet, exchanges, subs, positions, strategies, tg, activity, deposits, fees, charges] = await Promise.all([
    q(`SELECT full_name, email, plan, pro_until, default_horizon FROM users WHERE id = $1`),
    q(`SELECT balance_usdt FROM fuel_wallets WHERE user_id = $1`),
    q(`SELECT id, exchange, label, key_mask, is_sub_account, ip_whitelisted, is_active, withdraw_disabled_verified,
              last_balance_usdt, created_at FROM exchange_api_keys WHERE user_id = $1 ORDER BY created_at`),
    q(`SELECT s.*, h.cumulative_pnl_usdt, h.high_water_mark_usdt,
              COALESCE((SELECT SUM(total_fee_usdt) FROM fee_ledger f WHERE f.subscription_id = s.id), 0) AS fees_paid
         FROM copy_subscriptions s LEFT JOIN hwm_trackers h ON h.subscription_id = s.id
        WHERE s.follower_id = $1 ORDER BY s.created_at DESC`),
    q(`SELECT id, subscription_id, symbol, side, market_type, entry_price, margin_usd, leverage, opened_at
         FROM trades_ledger WHERE user_id = $1 AND status = 'OPEN' ORDER BY opened_at DESC`),
    q(`SELECT * FROM strategies WHERE user_id = $1 ORDER BY created_at DESC`),
    q(`SELECT telegram_chat_id, link_token, min_confidence_alert, is_active, prefs FROM telegram_links WHERE user_id = $1`),
    q(`SELECT id, tone, title, body, created_at FROM activity_log WHERE user_id = $1 ORDER BY created_at DESC LIMIT 60`),
    q(`SELECT id, source, tx_ref, amount_usdt, created_at FROM fuel_deposits WHERE user_id = $1 ORDER BY created_at DESC LIMIT 50`),
    q(`SELECT f.id, f.total_fee_usdt, f.created_at, s.name FROM fee_ledger f JOIN copy_subscriptions s ON s.id = f.subscription_id
        WHERE f.follower_id = $1 ORDER BY f.created_at DESC LIMIT 50`),
    q(`SELECT id, kind, amount_usdt, created_at FROM fuel_charges WHERE user_id = $1 ORDER BY created_at DESC LIMIT 50`),
  ]);
  const u = user[0];
  const t = tg[0];
  const fuelTx = [
    ...deposits.map((d) => ({
      id: d.id,
      kind: "DEPOSIT" as const,
      amount: num(d.amount_usdt),
      at: ts(d.created_at),
      note: d.source === "RIAL_GATEWAY" ? "واریز از درگاه ریالی" : `واریز USDT شبکه ${d.source}`,
      ref: String(d.tx_ref).slice(0, 10) + "…",
    })),
    ...fees.map((f) => ({ id: f.id, kind: "FEE" as const, amount: -num(f.total_fee_usdt), at: ts(f.created_at), note: `کارمزد HWM — ${f.name}` })),
    ...charges.map((c) => ({ id: c.id, kind: "PRO" as const, amount: -num(c.amount_usdt), at: ts(c.created_at), note: "اشتراک ماهانه Pro" })),
  ].sort((a, b) => b.at - a.at);

  return {
    version: 2,
    name: u?.full_name || u?.email?.split("@")[0] || "کاربر",
    plan: u?.plan ?? "FREE",
    proUntil: u?.pro_until ? ts(u.pro_until) : undefined,
    fuel: num(wallet[0]?.balance_usdt),
    fuelTx,
    exchanges: exchanges.map((e) => ({
      id: e.id,
      exchange: e.exchange,
      label: e.label || e.exchange,
      keyMask: e.key_mask,
      isSubAccount: e.is_sub_account,
      ipWhitelist: e.ip_whitelisted,
      balanceUsdt: num(e.last_balance_usdt),
      connectedAt: ts(e.created_at),
      verified: e.is_active && e.withdraw_disabled_verified,
    })),
    subs: subs.map((s) => ({
      id: s.id,
      source: s.source_type,
      masterId: s.master_id ?? undefined,
      strategyId: s.strategy_id ?? undefined,
      name: s.name || (s.source_type === "AUTO_BOT" ? "Auto-Bot" : "کپی تریدر"),
      exchangeId: s.exchange_key_id,
      market: s.market_type,
      allocationPct: num(s.allocation_pct),
      dailyStopPct: num(s.daily_stop_loss_pct),
      maxSlippagePct: num(s.max_slippage_pct),
      maxLeverage: num(s.max_leverage),
      minConfidence: num(s.min_confidence),
      status: s.status,
      cumulativePnl: num(s.cumulative_pnl_usdt),
      hwm: num(s.high_water_mark_usdt),
      feesPaid: num(s.fees_paid),
      createdAt: ts(s.created_at),
      budget: s.source_type === "AUTO_BOT" ? num(s.capital_budget_usdt) : undefined,
      execMode: s.exec_mode,
      pausedReason: s.paused_reason ?? null,
    })),
    positions: positions.map((p) => ({
      id: p.id,
      subId: p.subscription_id,
      symbol: String(p.symbol).replace(/[/:].*$/, "").replace(/USDT$/, ""),
      side: p.side,
      market: p.market_type,
      entry: num(p.entry_price),
      marginUsd: num(p.margin_usd),
      leverage: num(p.leverage),
      stopLoss: 0,
      takeProfit: 0,
      openedAt: ts(p.opened_at),
    })),
    strategies: strategies.map((s) => ({
      id: s.id,
      name: s.name,
      horizon: s.horizon,
      weights: {
        fundamental: num(s.w_fundamental) * 100,
        technical: num(s.w_technical) * 100,
        derivatives: num(s.w_derivatives) * 100,
        news: num(s.w_news) * 100,
        sentiment: num(s.w_sentiment) * 100,
      },
      entry: num(s.entry_threshold),
      exit: num(s.exit_threshold),
      allowShort: s.allow_short,
      createdAt: ts(s.created_at),
      returnPct: num(s.backtest_summary?.returnPct),
      winRate: num(s.backtest_summary?.winRate),
      maxDd: num(s.backtest_summary?.maxDd),
    })),
    telegram: {
      linked: !!t?.is_active,
      username: t?.telegram_chat_id ? String(t.telegram_chat_id) : undefined,
      token: t?.link_token ?? "",
      prefs: {
        signals: t?.prefs?.signals ?? true,
        minConfidence: num(t?.min_confidence_alert ?? 70),
        trades: t?.prefs?.trades ?? true,
        risk: t?.prefs?.risk ?? true,
        daily: t?.prefs?.daily ?? false,
      },
    },
    activity: activity.map((a) => ({ id: String(a.id), at: ts(a.created_at), tone: a.tone, title: a.title, body: a.body })),
    defaultHorizon: u?.default_horizon ?? "SHORT_TERM",
  };
}
