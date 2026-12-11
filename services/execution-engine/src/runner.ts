/**
 * حلقه اجرای ربات‌ها — یک مسیر برای لایو و Paper.
 *
 * هر دقیقه برای هر ربات AUTO_BOT:
 *  ۱. بسته‌شدن‌ها (SL/TP/دستی) از صرافی خوانده و در trades_ledger ثبت می‌شوند.
 *  ۲. Equity حساب می‌شود (تحقق‌یافته + باز) و riskmonitor تصمیم می‌گیرد.
 *  ۳. KILL → همه پوزیشن‌های ربات بسته، ربات PAUSED_RISK، هشدار فوری تلگرام. ادامه فقط دستی (وب).
 *     سقف روزانه → ورود جدید تا پایان روز UTC ممنوع، هشدار یک‌باره.
 *  ۴. اگر آزاد است: سیگنال‌های تازه صف bot_signals با سقف بودجه اندازه‌گذاری و با همان
 *     executeGuardedOrder اجرا می‌شوند (قفل لغزش، SL/TP روی صرافی، گرد کردن حجم).
 *
 * تفاوت لایو و Paper فقط در Venue است (کلاینت CCXT واقعی یا PaperExchange) و نحوه خواندن
 * بسته‌شدن‌ها؛ تصمیم، اندازه‌گذاری، اجرای سفارش و ثبت دفتر یکی‌اند.
 */
import { sizePosition } from "./capital";
import { executeGuardedOrder, type ExchangeLike, type MarketType } from "./exchange";
import { botEquity, evaluateRisk, initialState, unrealizedPnl, type OpenTrade, type RiskState } from "./riskmonitor";
import type { Query } from "./worker";
import { ROTATION_KEY, runRotation } from "./rotation";

export interface Bot {
  id: string;
  follower_id: string;
  status: string;
  paused_reason: string | null;
  capital_budget_usdt: number;
  exec_mode: "LIVE" | "PAPER";
  risk_equity_basis: "BOT" | "ACCOUNT";
  kill_drawdown_pct: number;
  daily_stop_loss_pct: number;
  max_leverage: number;
  max_slippage_pct: number;
  market_type: MarketType;
  strategy_key: string | null;
  exchange_key_id: string | null;
}

export interface LedgerTrade {
  id: string;
  symbol: string;
  side: "LONG" | "SHORT";
  qty: number;
  entry_price: number;
  margin_usd: number;
  leverage: number;
  fees_usd: number;
  client_order_id: string;
  opened_at: Date;
}

export interface Closure {
  tradeId: string;
  exitPrice: number;
  exitFeeUsd: number;
  source: "STOP" | "TAKE_PROFIT" | "MANUAL" | "BOT" | "LIQUIDATION" | "MIXED" | "KILL_SWITCH";
  /** اگر venue PnL را خودش از fillها حساب کرده (لایو)، بدون کارمزد ورود */
  realizedBeforeEntryFee?: number;
}

export type VenueClient = ExchangeLike & {
  fetchBalance(): Promise<{ free?: Record<string, number>; total?: Record<string, number> }>;
  cancelAllOrders?(symbol: string): Promise<unknown>;
};

export interface Venue {
  mode: "LIVE" | "PAPER";
  client: VenueClient;
  /** هزینه تخمینی خروج هر طرف برای Equity (کارمزد + لغزش) */
  exitCostRate: number;
  pollClosures(open: LedgerTrade[]): Promise<Closure[]>;
  entryFeeUsd(clientOrderId: string, amount: number, price: number): number;
  exitFeeUsd(amount: number, price: number): number;
  persist(): Promise<void>;
}

export interface RunnerDeps {
  query: Query;
  venueFor(bot: Bot): Promise<Venue>;
  notify(userId: string, text: string): Promise<boolean>;
  now?: () => Date;
}

const num = (v: unknown) => (v === null || v === undefined ? 0 : Number(v));
const pct = (x: number) => `${x.toFixed(2)}٪`;

async function loadOpen(q: Query, subId: string): Promise<LedgerTrade[]> {
  const { rows } = await q(
    `SELECT id, symbol, side, qty, entry_price, margin_usd, leverage, fees_usd, client_order_id, opened_at
       FROM trades_ledger WHERE subscription_id = $1 AND status = 'OPEN' ORDER BY opened_at`,
    [subId],
  );
  return rows.map((r) => ({ ...r, qty: num(r.qty), entry_price: num(r.entry_price), margin_usd: num(r.margin_usd), leverage: num(r.leverage), fees_usd: num(r.fees_usd) }));
}

async function recordClosure(q: Query, t: LedgerTrade, c: Closure) {
  const dir = t.side === "LONG" ? 1 : -1;
  const gross = c.realizedBeforeEntryFee ?? dir * (c.exitPrice - t.entry_price) * t.qty - c.exitFeeUsd;
  const net = gross - t.fees_usd;
  await q(
    `UPDATE trades_ledger SET status = 'CLOSED', exit_price = $2, net_pnl_usd = $3, fees_usd = fees_usd + $4,
            close_source = $5, closed_at = NOW() WHERE id = $1 AND status = 'OPEN'`,
    [t.id, c.exitPrice, net, c.exitFeeUsd, c.source],
  );
}

async function markPrices(client: VenueClient, open: LedgerTrade[]): Promise<OpenTrade[]> {
  const out: OpenTrade[] = [];
  for (const t of open) {
    let mark: number | null = null;
    try {
      const tk = await client.fetchTicker(t.symbol);
      // ارزش‌گذاری با قیمتی که واقعاً می‌شود خارج شد: لانگ با bid، شورت با ask
      mark = (t.side === "LONG" ? tk.bid : tk.ask) ?? tk.last ?? null;
    } catch {
      mark = null;
    }
    out.push({ side: t.side, qty: t.qty, entryPrice: t.entry_price, markPrice: mark });
  }
  return out;
}

export interface CloseAllResult {
  closed: string[];
  failed: Array<{ symbol: string; error: string }>;
}

/** بستن همه پوزیشن‌های این ربات (نه کل حساب). شکست یک نماد بقیه را متوقف نمی‌کند. */
export async function closeAllForBot(q: Query, bot: Bot, venue: Venue, open: LedgerTrade[]): Promise<CloseAllResult> {
  const res: CloseAllResult = { closed: [], failed: [] };
  for (const t of open) {
    try {
      if (venue.client.cancelAllOrders) await venue.client.cancelAllOrders(t.symbol).catch(() => undefined);
      const side = t.side === "LONG" ? "sell" : "buy";
      const params = bot.market_type === "FUTURES" ? { reduceOnly: true } : {};
      let order;
      try {
        order = await venue.client.createOrder(t.symbol, "market", side, t.qty, undefined, params);
      } catch {
        order = await venue.client.createOrder(t.symbol, "market", side, t.qty, undefined, params); // یک تلاش دوباره
      }
      let px = order.average;
      if (!px) {
        const tk = await venue.client.fetchTicker(t.symbol);
        px = (t.side === "LONG" ? tk.bid : tk.ask) ?? tk.last;
      }
      await recordClosure(q, t, { tradeId: t.id, exitPrice: Number(px), exitFeeUsd: venue.exitFeeUsd(t.qty, Number(px)), source: "KILL_SWITCH" });
      res.closed.push(t.symbol);
    } catch (e) {
      res.failed.push({ symbol: t.symbol, error: e instanceof Error ? e.message : String(e) });
    }
  }
  return res;
}

async function event(q: Query, subId: string, kind: string, equity: number | null, hwm: number | null, detail: Record<string, unknown>) {
  await q(`INSERT INTO bot_risk_events (subscription_id, kind, equity_usdt, hwm_usdt, detail) VALUES ($1,$2,$3,$4,$5)`, [subId, kind, equity, hwm, JSON.stringify(detail)]);
}

async function loadState(q: Query, subId: string): Promise<RiskState | null> {
  const { rows } = await q(`SELECT hwm_equity_usdt, day_utc::text AS day_utc, day_start_equity_usdt, daily_blocked FROM bot_risk_state WHERE subscription_id = $1`, [subId]);
  if (!rows.length) return null;
  const r = rows[0];
  // DATE به‌صورت متن خوانده می‌شود: pg آن را Date با منطقه زمانی سرور می‌سازد و در +03:30 یک روز عقب می‌افتد
  const day = String(r.day_utc).slice(0, 10);
  return { hwm: num(r.hwm_equity_usdt), dayUtc: day, dayStartEquity: num(r.day_start_equity_usdt), dailyBlocked: !!r.daily_blocked };
}

async function saveState(q: Query, subId: string, s: RiskState, equity: number, realized: number, unrealized: number) {
  await q(
    `INSERT INTO bot_risk_state (subscription_id, hwm_equity_usdt, day_utc, day_start_equity_usdt, last_equity_usdt,
                                 last_realized_usdt, last_unrealized_usdt, daily_blocked, updated_at)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,NOW())
     ON CONFLICT (subscription_id) DO UPDATE SET hwm_equity_usdt = EXCLUDED.hwm_equity_usdt, day_utc = EXCLUDED.day_utc,
       day_start_equity_usdt = EXCLUDED.day_start_equity_usdt, last_equity_usdt = EXCLUDED.last_equity_usdt,
       last_realized_usdt = EXCLUDED.last_realized_usdt, last_unrealized_usdt = EXCLUDED.last_unrealized_usdt,
       daily_blocked = EXCLUDED.daily_blocked, updated_at = NOW()`,
    [subId, s.hwm, s.dayUtc, s.dayStartEquity, equity, realized, unrealized, s.dailyBlocked],
  );
}

export interface BotTickResult {
  botId: string;
  action: "NONE" | "BLOCK_NEW" | "KILL" | "PAUSED_RETRY" | "ERROR";
  equity?: number;
  drawdownPct?: number;
  executed: number;
  closures: number;
  detail?: string;
}

export async function runBot(d: RunnerDeps, bot: Bot): Promise<BotTickResult> {
  const q = d.query;
  const now = (d.now ?? (() => new Date()))();
  const venue = await d.venueFor(bot);
  const budget = num(bot.capital_budget_usdt);

  // ۱. بسته‌شدن‌های SL/TP/دستی
  let open = await loadOpen(q, bot.id);
  // VT20 سفارش شرطی (SL/TP) روی صرافی ندارد و همه فروش‌هایش سفارش خود runner است؛ پایش «بسته‌شدن بیرونی»
  // در لایو فروش‌های چرخش را دوباره ثبت می‌کرد. فروش دستی بیرونی را تطبیق حسابداری می‌گیرد و ربات را متوقف می‌کند.
  const closures = bot.strategy_key === ROTATION_KEY ? [] : await venue.pollClosures(open);
  for (const c of closures) {
    const t = open.find((x) => x.id === c.tradeId);
    if (t) await recordClosure(q, t, c);
  }
  open = await loadOpen(q, bot.id);

  // ربات متوقف‌شده با Kill: فقط تلاش دوباره برای بستن باقی‌مانده‌ها
  if (bot.status === "PAUSED_RISK") {
    let detail = "";
    if (open.length) {
      const r = await closeAllForBot(q, bot, venue, open);
      detail = JSON.stringify(r);
      if (r.closed.length) await d.notify(bot.follower_id, `🧯 بستن پوزیشن‌های باقی‌مانده ربات: ${r.closed.join("، ")}${r.failed.length ? ` — هنوز باز: ${r.failed.map((f) => f.symbol).join("، ")}` : ""}`);
    }
    await venue.persist();
    return { botId: bot.id, action: "PAUSED_RETRY", executed: 0, closures: closures.length, detail };
  }

  // ۲. Equity و تصمیم ریسک
  const marks = await markPrices(venue.client, open);
  const { rows: rz } = await q(`SELECT COALESCE(SUM(net_pnl_usd), 0) AS r FROM trades_ledger WHERE subscription_id = $1 AND status <> 'OPEN'`, [bot.id]);
  const realized = num(rz[0]?.r);
  const botEq = botEquity({ budgetUsdt: budget, realizedNetPnlUsdt: realized, open: marks, exitCostRate: venue.exitCostRate });
  let eq = botEq;
  if (bot.risk_equity_basis === "ACCOUNT") {
    const bal = await venue.client.fetchBalance();
    const total = num(bal.total?.USDT);
    // اسپات: دارایی‌های پایه ربات جزو موجودی USDT نیستند → ارزش بازارشان اضافه می‌شود
    const spotValue = bot.market_type === "SPOT" ? marks.reduce((s, m) => s + (m.markPrice ?? 0) * m.qty * (1 - venue.exitCostRate), 0) : 0;
    const u = unrealizedPnl(marks, venue.exitCostRate);
    eq = { equity: total + (bot.market_type === "SPOT" ? spotValue : u.pnl), unrealized: u.pnl, complete: u.complete };
  }
  const prev = (await loadState(q, bot.id)) ?? initialState(eq.equity, now);
  const dec = evaluateRisk(prev, eq, { killDrawdownPct: num(bot.kill_drawdown_pct), dailyStopPct: num(bot.daily_stop_loss_pct) }, now);
  await saveState(q, bot.id, dec.state, eq.equity, realized, eq.unrealized);

  // ۳. Kill Switch
  if (dec.action === "KILL") {
    const r = await closeAllForBot(q, bot, venue, open);
    const reason = `KILL_SWITCH: افت ${pct(dec.drawdownPct)} از اوج ${dec.state.hwm.toFixed(2)}`;
    await q(`UPDATE copy_subscriptions SET status = 'PAUSED_RISK', paused_reason = $2, paused_at = NOW() WHERE id = $1`, [bot.id, reason]);
    await event(q, bot.id, "KILL_SWITCH", eq.equity, dec.state.hwm, { drawdownPct: dec.drawdownPct, closed: r.closed, failed: r.failed, mode: venue.mode });
    const msg =
      `🛑 Kill Switch فعال شد (${venue.mode === "PAPER" ? "Paper" : "حساب واقعی"})\n` +
      `ارزش ربات ${eq.equity.toFixed(2)}$، ${pct(dec.drawdownPct)} زیر اوج ${dec.state.hwm.toFixed(2)}$.\n` +
      `بسته شد: ${r.closed.length ? r.closed.join("، ") : "پوزیشن بازی نبود"}` +
      (r.failed.length ? `\n⚠️ بسته نشد: ${r.failed.map((f) => f.symbol).join("، ")} — لطفاً در صرافی بررسی کنید.` : "") +
      `\nربات متوقف است و فقط با تأیید دستی از وب ادامه می‌دهد.`;
    await d.notify(bot.follower_id, msg);
    await venue.persist();
    return { botId: bot.id, action: "KILL", equity: eq.equity, drawdownPct: dec.drawdownPct, executed: 0, closures: closures.length };
  }
  if (dec.dailyJustTriggered) {
    await event(q, bot.id, "DAILY_LIMIT", eq.equity, dec.state.hwm, { dailyPnlPct: dec.dailyPnlPct });
    await d.notify(bot.follower_id, `⏸ سقف ضرر روزانه: ارزش ربات ${pct(dec.dailyPnlPct)} نسبت به شروع روز. تا پایان روز (UTC) معامله جدید باز نمی‌شود.`);
  }

  // ۴الف. استراتژی چرخش (VT20): اجرای تصمیم روزانه پایتون در همین مسیر
  if (bot.strategy_key === ROTATION_KEY) {
    const r = await runRotation({ query: q, notify: d.notify, now }, bot, venue, { action: dec.action, reason: dec.reason }, eq.equity, dec.state.hwm);
    await venue.persist();
    return { botId: bot.id, action: r.mismatch ? "KILL" : dec.action, equity: eq.equity, drawdownPct: dec.drawdownPct, executed: r.executed, closures: closures.length, detail: r.mismatch ? `ACCOUNTING_MISMATCH ${r.mismatch.join("; ")}` : r.status };
  }

  // ۴. سیگنال‌ها
  let executed = 0;
  const { rows: sigs } = bot.strategy_key
    ? await q(
        `SELECT s.* FROM bot_signals s
          WHERE s.strategy_key = $1 AND s.expires_at > $2 AND s.created_at >= $3
            AND NOT EXISTS (SELECT 1 FROM bot_signal_runs r WHERE r.signal_id = s.id AND r.subscription_id = $4)
          ORDER BY s.created_at LIMIT 20`,
        [bot.strategy_key, now, new Date(now.getTime() - 6 * 3600_000), bot.id],
      )
    : { rows: [] as any[] };
  const run = (sigId: string, outcome: string, tradeId: string | null = null) =>
    q(`INSERT INTO bot_signal_runs (signal_id, subscription_id, outcome, trade_id) VALUES ($1,$2,$3,$4) ON CONFLICT DO NOTHING`, [sigId, bot.id, outcome, tradeId]);

  for (const s of sigs) {
    if (dec.action !== "NONE") {
      await run(s.id, `SKIPPED_${dec.reason ?? "RISK"}`);
      continue;
    }
    if (open.some((t) => t.symbol === s.symbol)) {
      await run(s.id, "ALREADY_OPEN");
      continue;
    }
    if (bot.market_type === "SPOT" && s.side === "SHORT") {
      await run(s.id, "SPOT_SHORT_NOT_SUPPORTED");
      continue;
    }
    const bal = await venue.client.fetchBalance();
    const sized = sizePosition({
      budgetUsdt: budget,
      botEquityUsdt: botEq.equity,
      open: open.map((t) => ({ marginUsdt: t.margin_usd, leverage: t.leverage })),
      sizePct: num(s.size_pct),
      leverage: 1,
      maxLeverage: Math.max(1, num(bot.max_leverage)),
      accountFreeUsdt: num(bal.free?.USDT),
    });
    if (!sized.ok) {
      await run(s.id, sized.reason);
      continue;
    }
    const clientOrderId = `qt-${String(s.id).slice(0, 8)}-${bot.id.slice(0, 8)}`;
    let res;
    try {
      res = await executeGuardedOrder(
        venue.client,
        {
          symbol: s.symbol,
          marketType: bot.market_type,
          side: s.side,
          marginUsdt: sized.marginUsdt,
          leverage: sized.leverage,
          signalPrice: num(s.signal_price),
          stopLoss: num(s.stop_loss),
          takeProfit: num(s.take_profit),
          clientOrderId,
        },
        // سقف روزانه را riskmonitor با Equity واقعی اعمال کرده؛ اینجا فقط قفل لغزش و اهرم
        { followerBalanceUsdt: budget, dailyRealizedLossUsdt: 0, dailyStopLossPct: 100, maxLeverage: Math.max(1, num(bot.max_leverage)), maxSlippagePct: num(bot.max_slippage_pct) },
      );
    } catch (e) {
      res = { executed: false as const, reason: `ERROR:${e instanceof Error ? e.message : String(e)}`.slice(0, 40) };
    }
    if (!res.executed) {
      await run(s.id, res.reason.slice(0, 40));
      if (res.reason.startsWith("PROTECTION_FAILED") || res.reason.startsWith("ERROR")) {
        await event(q, bot.id, "ORDER_REJECTED", null, null, { signal: s.id, reason: res.reason });
      }
      continue;
    }
    const fee = venue.entryFeeUsd(clientOrderId, res.amount, res.filledPrice);
    const ins = await q(
      `INSERT INTO trades_ledger (subscription_id, user_id, exchange, symbol, market_type, side, leverage, client_order_id, qty,
                                  entry_price, margin_usd, stop_loss, take_profit, exec_mode, fees_usd)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15) RETURNING id`,
      [bot.id, bot.follower_id, venue.mode === "PAPER" ? "PAPER" : "LIVE", s.symbol, bot.market_type, s.side, res.effectiveLeverage,
       clientOrderId, res.amount, res.filledPrice, sized.marginUsdt, num(s.stop_loss), num(s.take_profit), venue.mode, fee],
    );
    await run(s.id, "EXECUTED", ins.rows[0].id);
    open = await loadOpen(q, bot.id);
    executed++;
  }
  await venue.persist();
  return { botId: bot.id, action: dec.action, equity: eq.equity, drawdownPct: dec.drawdownPct, executed, closures: closures.length };
}

export async function runOnce(d: RunnerDeps): Promise<BotTickResult[]> {
  const { rows } = await d.query(
    `SELECT s.* FROM copy_subscriptions s
      WHERE s.source_type = 'AUTO_BOT'
        AND (s.status = 'ACTIVE'
             OR (s.status = 'PAUSED_RISK' AND s.paused_reason LIKE 'KILL_SWITCH%'
                 AND EXISTS (SELECT 1 FROM trades_ledger t WHERE t.subscription_id = s.id AND t.status = 'OPEN')))`,
  );
  const out: BotTickResult[] = [];
  for (const bot of rows as Bot[]) {
    try {
      out.push(await runBot(d, bot));
    } catch (e) {
      out.push({ botId: bot.id, action: "ERROR", executed: 0, closures: 0, detail: e instanceof Error ? e.message : String(e) });
    }
  }
  return out;
}

// ───────────────────────── Venueها ─────────────────────────

import { PaperExchange, newPaperState, PAPER_COSTS, type PaperState, type PriceFeed } from "./paper";
import { reconcilePosition, type Fill } from "./reconcile";

/** Paper: همان مسیر، با PaperExchange. وضعیت حساب در paper_accounts ذخیره می‌شود. */
export async function paperVenue(q: Query, bot: Bot, feed: PriceFeed, initialCashUsdt: number): Promise<Venue> {
  const { rows } = await q(`SELECT state FROM paper_accounts WHERE subscription_id = $1`, [bot.id]);
  const state: PaperState = rows[0]?.state ?? newPaperState(initialCashUsdt, bot.market_type);
  const ex = new PaperExchange(state, feed);
  const exitCost = PAPER_COSTS.feeRate + PAPER_COSTS.slippageRate;
  return {
    mode: "PAPER",
    client: ex,
    exitCostRate: exitCost,
    async pollClosures(open) {
      const fills = await ex.tick();
      const out: Closure[] = [];
      for (const f of fills) {
        const t = open.find((x) => x.symbol === f.symbol);
        if (t) out.push({ tradeId: t.id, exitPrice: f.price, exitFeeUsd: f.feeUsdt, source: f.kind === "STOP" ? "STOP" : "TAKE_PROFIT" });
      }
      return out;
    },
    entryFeeUsd(clientOrderId, amount, price) {
      const f = [...ex.state.fills].reverse().find((x) => x.clientOrderId === clientOrderId && x.kind === "MARKET");
      return f ? f.feeUsdt : amount * price * PAPER_COSTS.feeRate;
    },
    exitFeeUsd(amount, price) {
      return amount * price * PAPER_COSTS.feeRate;
    },
    async persist() {
      await q(
        `INSERT INTO paper_accounts (subscription_id, state, updated_at) VALUES ($1, $2, NOW())
         ON CONFLICT (subscription_id) DO UPDATE SET state = EXCLUDED.state, updated_at = NOW()`,
        [bot.id, JSON.stringify(ex.state)],
      );
    },
  };
}

type LiveClient = VenueClient & {
  fetchMyTrades?(symbol: string, since?: number): Promise<Array<{ id: string; side: "buy" | "sell"; amount: number; price: number; fee?: { cost?: number }; clientOrderId?: string; order?: string; info?: unknown }>>;
};

/**
 * لایو: بسته‌شدن‌ها از fillهای واقعی صرافی (fetchMyTrades) با reconcilePosition. اگر روی همان نماد
 * مقدار بیشتری از سهم ربات باز باشد (معامله دستی کاربر)، تفکیک ممکن نیست → ربات متوقف می‌شود.
 */
export function liveVenue(client: LiveClient, bot: Bot, rates: { takerFee: number; slippage: number }, q: Query): Venue {
  return {
    mode: "LIVE",
    client,
    exitCostRate: rates.takerFee + rates.slippage,
    async pollClosures(open) {
      const out: Closure[] = [];
      if (!client.fetchMyTrades) return out;
      for (const t of open) {
        const fills = (await client.fetchMyTrades(t.symbol, new Date(t.opened_at).getTime())).filter((f) => f.clientOrderId !== t.client_order_id);
        let exchangeQty = 0;
        if (bot.market_type === "FUTURES" && client.fetchPositions) {
          const p = (await client.fetchPositions([t.symbol])).find((x) => x.symbol === t.symbol);
          exchangeQty = Math.abs(Number(p?.contracts ?? 0));
        } else {
          const base = t.symbol.split("/")[0];
          const bal = await client.fetchBalance();
          exchangeQty = Math.min(Number(bal.total?.[base] ?? 0), t.qty);
        }
        const fl: Fill[] = fills.map((f) => ({ id: f.id, side: f.side, amount: f.amount, price: f.price, feeUsdt: Number(f.fee?.cost ?? 0), clientOrderId: f.clientOrderId }));
        const r = reconcilePosition({ side: t.side, qty: t.qty, entryPrice: t.entry_price }, fl, exchangeQty);
        if (r.conflict) {
          await q(`UPDATE copy_subscriptions SET status = 'PAUSED_RISK', paused_reason = $2, paused_at = NOW() WHERE id = $1`, [bot.id, `CONFLICT: ${t.symbol}`]);
          continue;
        }
        if (r.remainingQty <= 1e-9 && r.closedQty > 0) {
          const dir = t.side === "LONG" ? 1 : -1;
          const exitFees = fl.filter((f) => f.side === (t.side === "LONG" ? "sell" : "buy")).reduce((s, f) => s + f.feeUsdt, 0);
          const exitPrice = t.entry_price + (r.realizedNetPnlUsdt + exitFees) / (dir * t.qty);
          const src = r.sources.length === 1 ? (r.sources[0] as Closure["source"]) : "MIXED";
          out.push({ tradeId: t.id, exitPrice, exitFeeUsd: exitFees, source: src, realizedBeforeEntryFee: r.realizedNetPnlUsdt });
        }
      }
      return out;
    },
    entryFeeUsd(_id, amount, price) {
      return amount * price * rates.takerFee;
    },
    exitFeeUsd(amount, price) {
      return amount * price * rates.takerFee;
    },
    async persist() {},
  };
}
