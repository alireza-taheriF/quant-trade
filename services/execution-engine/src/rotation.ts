/**
 * اجرای استراتژی چرخش VT20 در همان runner مشترک لایو/Paper.
 *
 * تصمیم روزانه را کار پایتونی alpha4.live (همان decide_day بک‌تست) در rotation_decisions/rotation_orders
 * می‌نویسد. این ماژول فقط اجرا می‌کند:
 *  - فقط تصمیم «امروز UTC»؛ سفارش‌های PENDING روزهای قبل SKIPPED (EXPIRED) می‌شوند، چون تصمیم امروز
 *    از دارایی واقعی ساخته شده و اجرای دیرهنگام دیروز یعنی واگرایی.
 *  - قفل اتمی تصمیم (PENDING → EXECUTING) و client_order_id یکتا → سفارش تکراری ممکن نیست.
 *  - اول فروش‌ها (FIFO روی لات‌های دفتر، فروش جزئی لات را می‌شکند)، بعد خریدها با سقف نقد آزاد و بودجه.
 *  - اگر ریسک ورود جدید را بسته باشد (سقف روزانه/قیمت ناقص)، فروش‌ها انجام و خریدها SKIPPED.
 *  - بعد از اجرا: تطبیق حسابداری دفتر با حساب Paper؛ اختلاف → توقف فوری ربات.
 *  - Equity روزانه، پیام‌های تلگرام (شروع، تغییر رژیم، Rebalance، حد ضرر متحرک، گزارش هفتگی،
 *    نبود تصمیم، خطا).
 */
import type { Query } from "./worker";
import type { Bot, LedgerTrade, Venue } from "./runner";

export const ROTATION_KEY = "VT20";
const PRICE_GUARD = 0.05;
const MIN_ORDER_USDT = 5;

const num = (v: unknown) => (v === null || v === undefined ? 0 : Number(v));
const usd = (x: number) => `${x.toFixed(2)}$`;
const pctS = (x: number) => `${x >= 0 ? "+" : ""}${(100 * x).toFixed(2)}٪`;
const dayOf = (d: Date) => d.toISOString().slice(0, 10);
const base = (sym: string) => sym.split("/")[0];
const precise = (venue: Venue, symbol: string, x: number) =>
  typeof venue.client.amountToPrecision === "function" ? Number(venue.client.amountToPrecision(symbol, x)) : Math.floor(x * 1e8) / 1e8;

export interface RotationDeps {
  query: Query;
  notify(userId: string, text: string): Promise<boolean>;
  now: Date;
}

interface OrderRow {
  id: string;
  seq: number;
  symbol: string;
  side: "BUY" | "SELL";
  qty: string | null;
  notional_usdt: string | null;
  ref_price: string;
  reason: string;
  client_order_id: string;
}

export interface Fill {
  symbol: string;
  side: "BUY" | "SELL";
  reason: string;
  qty: number;
  price: number;
  ref: number;
  fee: number;
}

async function loadOpen(q: Query, subId: string): Promise<LedgerTrade[]> {
  const { rows } = await q(
    `SELECT id, symbol, side, qty, entry_price, margin_usd, leverage, fees_usd, client_order_id, opened_at
       FROM trades_ledger WHERE subscription_id = $1 AND status = 'OPEN' ORDER BY opened_at, client_order_id`,
    [subId],
  );
  return rows.map((r) => ({ ...r, qty: num(r.qty), entry_price: num(r.entry_price), margin_usd: num(r.margin_usd), leverage: num(r.leverage), fees_usd: num(r.fees_usd) }));
}

/** فروش qty از لات‌های باز یک نماد (FIFO). لات بخشی‌فروخته شکسته می‌شود: سهم فروخته‌شده ردیف CLOSED جدا. */
export async function closeLotsFifo(q: Query, lots: LedgerTrade[], qty: number, exitPrice: number, exitFeeTotal: number, source: string, orderKey: string) {
  let left = qty;
  let i = 0;
  for (const t of lots) {
    if (left <= 1e-12) break;
    const x = Math.min(left, t.qty);
    const share = x / qty;
    const exitFee = exitFeeTotal * share;
    const entryFee = t.fees_usd * (x / t.qty);
    const net = (exitPrice - t.entry_price) * x - exitFee - entryFee;
    if (x >= t.qty - 1e-12) {
      await q(
        `UPDATE trades_ledger SET status='CLOSED', exit_price=$2, net_pnl_usd=$3, fees_usd=fees_usd+$4, close_source=$5, closed_at=NOW()
          WHERE id=$1 AND status='OPEN'`,
        [t.id, exitPrice, net, exitFee, source],
      );
    } else {
      const rest = t.qty - x;
      // اول سهم فروخته‌شده (با مقادیر قبل از تغییر لات)، بعد کوچک کردن لات باز
      await q(
        `INSERT INTO trades_ledger (subscription_id, user_id, exchange, symbol, market_type, side, leverage, client_order_id, qty,
                                    entry_price, exit_price, margin_usd, net_pnl_usd, status, close_source, exec_mode, fees_usd, opened_at, closed_at)
         SELECT subscription_id, user_id, exchange, symbol, market_type, side, leverage, $2, $3, entry_price, $4, margin_usd * $3 / qty,
                $5, 'CLOSED', $6, exec_mode, $7, opened_at, NOW()
           FROM trades_ledger WHERE id = $1`,
        [t.id, `${orderKey}#${i}`.slice(0, 64), x, exitPrice, net, source, entryFee + exitFee],
      );
      await q(`UPDATE trades_ledger SET qty=$2, margin_usd=margin_usd*$3, fees_usd=fees_usd*$3 WHERE id=$1 AND status='OPEN'`, [t.id, rest, rest / t.qty]);
    }
    left -= x;
    i++;
  }
}

/** نقد ربات از دید دفتر: بودجه + سود خالص بسته‌ها − بهای لات‌های باز (با کارمزد ورود). */
export async function ledgerBook(q: Query, subId: string, budget: number) {
  const { rows: r1 } = await q(`SELECT COALESCE(SUM(net_pnl_usd),0) AS r FROM trades_ledger WHERE subscription_id=$1 AND status<>'OPEN'`, [subId]);
  const open = await loadOpen(q, subId);
  const cost = open.reduce((s, t) => s + t.qty * t.entry_price + t.fees_usd, 0);
  const qty: Record<string, number> = {};
  for (const t of open) qty[t.symbol] = (qty[t.symbol] ?? 0) + t.qty;
  return { cash: budget + num(r1[0]?.r) - cost, qty, openCostBasis: open.reduce((s, t) => s + t.qty * t.entry_price, 0), open };
}

/** تطبیق دفتر با حساب Paper (و موجودی دارایی در لایو). خروجی: فهرست اختلاف‌ها (خالی = سالم). */
export async function reconcileAccounting(q: Query, bot: Bot, venue: Venue): Promise<string[]> {
  const book = await ledgerBook(q, bot.id, num(bot.capital_budget_usdt));
  const issues: string[] = [];
  const bal = await venue.client.fetchBalance();
  if (venue.mode === "PAPER") {
    const st = (venue.client as unknown as { state: { cashUsdt: number; holdings: Record<string, { qty: number }> } }).state;
    if (Math.abs(st.cashUsdt - book.cash) > 0.01) issues.push(`cash paper=${st.cashUsdt.toFixed(4)} ledger=${book.cash.toFixed(4)}`);
    const syms = new Set([...Object.keys(st.holdings), ...Object.keys(book.qty)]);
    for (const s of syms) {
      const a = st.holdings[s]?.qty ?? 0;
      const b = book.qty[s] ?? 0;
      if (Math.abs(a - b) > 1e-8 * Math.max(1, Math.abs(b))) issues.push(`${s} paper=${a} ledger=${b}`);
    }
  } else {
    for (const [s, b] of Object.entries(book.qty)) {
      const have = num(bal.total?.[base(s)]);
      if (have + 1e-8 < b * 0.999) issues.push(`${s} exchange=${have} < ledger=${b}`);
    }
  }
  return issues;
}

async function onceNotice(q: Query, subId: string, key: string): Promise<boolean> {
  const r = await q(`INSERT INTO bot_notices (subscription_id, key) VALUES ($1,$2) ON CONFLICT DO NOTHING`, [subId, key]);
  return (r.rowCount ?? 0) > 0;
}

async function riskEvent(q: Query, subId: string, kind: string, detail: Record<string, unknown>, equity: number | null = null) {
  await q(`INSERT INTO bot_risk_events (subscription_id, kind, equity_usdt, detail) VALUES ($1,$2,$3,$4)`, [subId, kind, equity, JSON.stringify(detail)]);
}

export async function recordEquityDaily(q: Query, subId: string, day: string, equity: number, hwm: number, exposure: number) {
  await q(
    `INSERT INTO bot_equity_daily (subscription_id, day_utc, first_equity_usdt, last_equity_usdt, min_equity_usdt, max_equity_usdt, hwm_usdt, exposure_usdt)
     VALUES ($1,$2,$3,$3,$3,$3,$4,$5)
     ON CONFLICT (subscription_id, day_utc) DO UPDATE SET last_equity_usdt=EXCLUDED.last_equity_usdt,
       min_equity_usdt=LEAST(bot_equity_daily.min_equity_usdt, EXCLUDED.last_equity_usdt),
       max_equity_usdt=GREATEST(bot_equity_daily.max_equity_usdt, EXCLUDED.last_equity_usdt),
       hwm_usdt=EXCLUDED.hwm_usdt, exposure_usdt=EXCLUDED.exposure_usdt, updated_at=NOW()`,
    [subId, day, equity, hwm, exposure],
  );
}

// ───────────── پیام‌ها ─────────────

export function msgStart(bot: Bot, budget: number): string {
  return (
    `🚀 شروع ${bot.exec_mode === "PAPER" ? "Paper Trading" : "معامله واقعی"} — استراتژی VT20\n` +
    `بودجه: ${usd(budget)} | Kill Switch: ${num(bot.kill_drawdown_pct)}٪ افت از اوج\n` +
    `چرخش مومنتوم ۱۴ روزه، ۱۰ ارز، Rebalance هفتگی، هدف نوسان ۲۰٪، رژیم BTC با تأیید ۳ روزه.\n` +
    `تصمیم‌ها روزانه بعد از ۰۰:۱۰ UTC (۰۳:۴۰ تهران).`
  );
}

export function msgDecision(raw: { regime_changed: string | null; rebalance: boolean; exposure: unknown; scale: unknown; regime_on: boolean }, fills: Fill[], failed: Array<{ symbol: string; error: string }>, equity: number): string[] {
  const dec = { ...raw, exposure: raw.exposure == null ? null : num(raw.exposure), scale: raw.scale == null ? null : num(raw.scale) };
  const out: string[] = [];
  if (dec.regime_changed === "ON") out.push(`🟢 رژیم بازار روشن شد (BTC بالای SMA200، روند و پهنای بازار مثبت، ۳ روز پیاپی). ورود به سبد چرخشی.`);
  if (dec.regime_changed === "OFF") {
    const sold = fills.filter((f) => f.reason === "REGIME_OFF");
    out.push(`🔴 رژیم بازار خاموش شد. ${sold.length ? `همه دارایی‌ها فروخته شد (${sold.map((f) => base(f.symbol)).join("، ")}) و` : ""} ربات ۱۰۰٪ USDT است.`);
  }
  for (const f of fills.filter((x) => x.reason === "TRAIL")) {
    out.push(`🧯 حد ضرر متحرک: ${base(f.symbol)} فروخته شد در ${f.price} (${usd(f.qty * f.price)}).`);
  }
  const reb = fills.filter((f) => ["ROTATE", "TRIM", "ENTER", "ADD"].includes(f.reason));
  if (dec.rebalance && dec.regime_on && (reb.length || dec.regime_changed === "ON")) {
    const buys = reb.filter((f) => f.side === "BUY").map((f) => `${base(f.symbol)} ${usd(f.qty * f.price)}`);
    const sells = reb.filter((f) => f.side === "SELL").map((f) => `${base(f.symbol)}${f.reason === "TRIM" ? " (کاهش)" : ""}`);
    out.push(
      `🔄 Rebalance هفتگی انجام شد\n` +
        `خرید: ${buys.length ? buys.join("، ") : "—"}\nفروش: ${sells.length ? sells.join("، ") : "—"}\n` +
        `درگیری سرمایه: ${((dec.exposure ?? 0) * 100).toFixed(0)}٪ (مقیاس نوسان ${(dec.scale ?? 1).toFixed(2)}) | ارزش ربات: ${usd(equity)}`,
    );
  }
  if (failed.length) out.push(`⚠️ سفارش ناموفق: ${failed.map((f) => `${base(f.symbol)} (${f.error})`).join("، ")}`);
  return out;
}

export function msgWeekly(r: { equity: number; budget: number; hwm: number; weekStart: number | null; maxDd: number; exposure: number; fees: number; orders: number; days: number; regimeOn?: boolean | null }): string {
  const dd = r.hwm > 0 ? r.equity / r.hwm - 1 : 0;
  return (
    `📊 گزارش هفتگی VT20 (روز ${r.days} آزمون)\n` +
    `ارزش ربات: ${usd(r.equity)} (${pctS(r.equity / r.budget - 1)} از شروع)\n` +
    (r.weekStart ? `هفته گذشته: ${pctS(r.equity / r.weekStart - 1)}\n` : "") +
    `اوج: ${usd(r.hwm)} | افت فعلی: ${(100 * Math.min(0, dd)).toFixed(2)}٪ | بیشترین افت دوره: ${(-100 * r.maxDd).toFixed(2)}٪\n` +
    (r.regimeOn == null ? "" : `رژیم بازار: ${r.regimeOn ? "روشن 🟢" : "خاموش 🔴 (۱۰۰٪ USDT)"}\n`) +
    `درگیری فعلی: ${usd(r.exposure)} | کارمزد هفته: ${usd(r.fees)} | سفارش‌های هفته: ${r.orders}`
  );
}

// ───────────── اجرای تصمیم ─────────────

export interface RotationResult {
  executed: number;
  failed: number;
  skipped: number;
  status?: string;
  mismatch?: string[];
}

export async function runRotation(d: RotationDeps, bot: Bot, venue: Venue, risk: { action: string; reason?: string }, equity: number, hwm: number): Promise<RotationResult> {
  const q = d.query;
  const today = dayOf(d.now);
  const budget = num(bot.capital_budget_usdt);
  const res: RotationResult = { executed: 0, failed: 0, skipped: 0 };

  if (await onceNotice(q, bot.id, "START")) {
    await riskEvent(q, bot.id, "STARTED", { mode: venue.mode, budget }, equity);
    await d.notify(bot.follower_id, msgStart(bot, budget));
  }

  // سفارش‌های مانده از روزهای قبل اجرا نمی‌شوند
  await q(`UPDATE rotation_orders SET status='SKIPPED', error='EXPIRED', executed_at=NOW() WHERE subscription_id=$1 AND status='PENDING' AND day_utc < $2`, [bot.id, today]);
  await q(`UPDATE rotation_decisions SET status='FAILED', note=COALESCE(note,'') || ' EXPIRED' WHERE subscription_id=$1 AND status IN ('PENDING','EXECUTING') AND day_utc < $2`, [bot.id, today]);

  // قفل اتمی تصمیم امروز
  const claim = await q(
    `UPDATE rotation_decisions SET status='EXECUTING' WHERE subscription_id=$1 AND day_utc=$2 AND status IN ('PENDING','EXECUTING')
     RETURNING regime_on, regime_changed, rebalance, exposure, scale, status`,
    [bot.id, today],
  );
  if (claim.rows.length) {
    const dec = claim.rows[0];
    const { rows: orders } = await q(
      `SELECT * FROM rotation_orders WHERE subscription_id=$1 AND day_utc=$2 AND status='PENDING' ORDER BY seq`,
      [bot.id, today],
    );
    const fills: Fill[] = [];
    const failed: Array<{ symbol: string; error: string }> = [];
    const costRate = venue.exitCostRate;
    for (const o of orders as OrderRow[]) {
      const ref = num(o.ref_price);
      const mark = async (status: string, extra: { qty?: number; price?: number; fee?: number; error?: string }) =>
        q(`UPDATE rotation_orders SET status=$2, fill_qty=$3, fill_price=$4, fee_usdt=$5, error=$6, executed_at=NOW() WHERE id=$1`,
          [o.id, status, extra.qty ?? null, extra.price ?? null, extra.fee ?? null, extra.error ?? null]);
      try {
        if (o.side === "SELL") {
          const lots = (await loadOpen(q, bot.id)).filter((t) => t.symbol === o.symbol);
          const held = lots.reduce((s, t) => s + t.qty, 0);
          const want = o.qty === null ? held : Math.min(num(o.qty), held);
          if (!(want > 0)) {
            await mark("SKIPPED", { error: "NOTHING_HELD" });
            res.skipped++;
            continue;
          }
          // فروش کامل: دقیقاً کل موجودی دفتر (بدون گرد کردن که ذره باقی بگذارد)؛ جزئی: گرد به دقت بازار
          const sellQty = o.qty === null ? want : precise(venue, o.symbol, want);
          const ord = await venue.client.createOrder(o.symbol, "market", "sell", sellQty, undefined, { clientOrderId: o.client_order_id });
          const px = num(ord.average) || num((await venue.client.fetchTicker(o.symbol)).bid);
          const fee = num((ord as { fee?: { cost?: number } }).fee?.cost) || venue.exitFeeUsd(sellQty, px);
          await closeLotsFifo(q, lots, sellQty, px, fee, o.reason, o.client_order_id);
          await mark("FILLED", { qty: sellQty, price: px, fee });
          fills.push({ symbol: o.symbol, side: "SELL", reason: o.reason, qty: sellQty, price: px, ref, fee });
        } else {
          if (risk.action !== "NONE") {
            await mark("SKIPPED", { error: `RISK_${risk.reason ?? risk.action}` });
            res.skipped++;
            continue;
          }
          const tk = await venue.client.fetchTicker(o.symbol);
          const ask = num(tk.ask ?? tk.last);
          if (!(ask > 0)) throw new Error("NO_PRICE");
          if (Math.abs(ask / ref - 1) > PRICE_GUARD) {
            await mark("FAILED", { error: `PRICE_MOVED ${(100 * (ask / ref - 1)).toFixed(1)}%` });
            failed.push({ symbol: o.symbol, error: "PRICE_MOVED" });
            res.failed++;
            continue;
          }
          const bal = await venue.client.fetchBalance();
          const book = await ledgerBook(q, bot.id, budget);
          const budgetRoom = budget - book.openCostBasis;
          const spend = Math.min(num(o.notional_usdt), num(bal.free?.USDT) / (1 + costRate), budgetRoom);
          if (spend < MIN_ORDER_USDT) {
            await mark("SKIPPED", { error: spend < num(o.notional_usdt) - 1e-6 ? "CASH_OR_BUDGET_CAP" : "BELOW_MIN_ORDER" });
            res.skipped++;
            continue;
          }
          // مقدار طوری که ارزش پرشده ≈ spend (لغزش مدل‌شده از قبل کسر می‌شود)؛ کارمزد جدا از نقد کم می‌شود
          const slip = costRate - venue.exitFeeUsd(1, 1);
          const amount = precise(venue, o.symbol, spend / (ask * (1 + slip)));
          const ord = await venue.client.createOrder(o.symbol, "market", "buy", amount, undefined, { clientOrderId: o.client_order_id });
          const px = num(ord.average) || ask;
          const fee = num((ord as { fee?: { cost?: number } }).fee?.cost) || venue.entryFeeUsd(o.client_order_id, amount, px);
          await q(
            `INSERT INTO trades_ledger (subscription_id, user_id, exchange, symbol, market_type, side, leverage, client_order_id, qty,
                                        entry_price, margin_usd, exec_mode, fees_usd)
             VALUES ($1,$2,$3,$4,'SPOT','LONG',1,$5,$6,$7,$8,$9,$10)`,
            [bot.id, bot.follower_id, venue.mode === "PAPER" ? "PAPER" : "LIVE", o.symbol, o.client_order_id, amount, px, amount * px, venue.mode, fee],
          );
          await mark("FILLED", { qty: amount, price: px, fee });
          fills.push({ symbol: o.symbol, side: "BUY", reason: o.reason, qty: amount, price: px, ref, fee });
        }
        res.executed++;
      } catch (e) {
        const msg = (e instanceof Error ? e.message : String(e)).slice(0, 200);
        await mark("FAILED", { error: msg });
        failed.push({ symbol: o.symbol, error: msg.slice(0, 40) });
        await riskEvent(q, bot.id, "ROTATION_ERROR", { order: o.client_order_id, error: msg });
        res.failed++;
      }
    }
    await venue.persist();
    const status = res.failed === 0 ? "DONE" : res.executed > 0 ? "PARTIAL" : orders.length ? "FAILED" : "DONE";
    const fees = fills.reduce((s, f) => s + f.fee, 0);
    const notional = fills.reduce((s, f) => s + f.qty * f.price, 0);
    // هزینه واقعی هر طرف نسبت به قیمت مرجع تصمیم (در جهت زیان) + کارمزد
    const costSum = fills.reduce((s, f) => s + f.qty * f.price * ((f.side === "BUY" ? f.price / f.ref - 1 : 1 - f.price / f.ref)) + f.fee, 0);
    const summary = { fills: fills.length, failed: res.failed, skipped: res.skipped, fees_usdt: fees, notional_usdt: notional, cost_per_side: notional ? costSum / notional : null };
    await q(`UPDATE rotation_decisions SET status=$3, summary=$4, executed_at=NOW() WHERE subscription_id=$1 AND day_utc=$2`, [bot.id, today, status, JSON.stringify(summary)]);
    res.status = status;
    try {
      for (const m of msgDecision(dec, fills, failed, equity)) await d.notify(bot.follower_id, m);
    } catch (e) {
      console.error("rotation notify failed", e); // پیام نباید جلوی تطبیق حسابداری را بگیرد
    }
    await q(`UPDATE rotation_decisions SET notified=TRUE WHERE subscription_id=$1 AND day_utc=$2`, [bot.id, today]);
  } else {
    // نبود تصمیم یا تصمیم SKIPPED (داده ناقص)
    const { rows } = await q(`SELECT status, note FROM rotation_decisions WHERE subscription_id=$1 AND day_utc=$2`, [bot.id, today]);
    if (rows[0]?.status === "SKIPPED" && (await onceNotice(q, bot.id, `SKIPPED-${today}`))) {
      await d.notify(bot.follower_id, `⚠️ تصمیم امروز VT20 ساخته نشد (${rows[0].note}). دارایی‌ها دست نخورد؛ فردا دوباره.`);
    }
    if (!rows.length && d.now.getUTCHours() >= 2 && (await onceNotice(q, bot.id, `MISSING-${today}`))) {
      await riskEvent(q, bot.id, "DECISION_MISSING", { day: today });
      await d.notify(bot.follower_id, `⚠️ تا ساعت ۰۲:۰۰ UTC تصمیم امروز VT20 ثبت نشده. کار روزانه (alpha4.live --daemon) را بررسی کنید.`);
    }
  }

  // تطبیق حسابداری — اختلاف = توقف فوری
  const issues = await reconcileAccounting(q, bot, venue);
  if (issues.length) {
    res.mismatch = issues;
    await q(`UPDATE copy_subscriptions SET status='PAUSED_RISK', paused_reason=$2, paused_at=NOW() WHERE id=$1`, [bot.id, `ACCOUNTING_MISMATCH: ${issues[0]}`.slice(0, 200)]);
    await riskEvent(q, bot.id, "ACCOUNTING_MISMATCH", { issues });
    await d.notify(bot.follower_id, `🛑 عدم تطابق حسابداری بین دفتر و حساب ${venue.mode === "PAPER" ? "Paper" : "صرافی"}: ${issues.slice(0, 3).join(" | ")}\nربات متوقف شد (شرط رد فوری آزمون).`);
  }

  // Equity روزانه و گزارش هفتگی (دوشنبه UTC، بعد از اجرای تصمیم)
  const book = await ledgerBook(q, bot.id, budget);
  await recordEquityDaily(q, bot.id, today, equity, hwm, book.openCostBasis);
  if (d.now.getUTCDay() === 1) {
    const { rows: st } = await q(`SELECT status FROM rotation_decisions WHERE subscription_id=$1 AND day_utc=$2`, [bot.id, today]);
    const ready = st.length ? st[0].status !== "PENDING" && st[0].status !== "EXECUTING" : d.now.getUTCHours() >= 2;
    if (ready && (await onceNotice(q, bot.id, `WEEK-${today}`))) {
      const weekAgo = dayOf(new Date(d.now.getTime() - 7 * 86400_000));
      const { rows: e } = await q(
        `SELECT day_utc::text AS day, last_equity_usdt, min_equity_usdt, max_equity_usdt FROM bot_equity_daily WHERE subscription_id=$1 ORDER BY day_utc`,
        [bot.id],
      );
      let peak = budget;
      let maxDd = 0;
      for (const r of e) {
        peak = Math.max(peak, num(r.max_equity_usdt));
        maxDd = Math.max(maxDd, 1 - num(r.min_equity_usdt) / peak);
      }
      const ws = e.find((r) => r.day === weekAgo);
      const { rows: f } = await q(
        `SELECT COALESCE(SUM(fee_usdt),0) AS fees, COUNT(*) FILTER (WHERE status='FILLED') AS n FROM rotation_orders WHERE subscription_id=$1 AND day_utc > $2 AND day_utc <= $3`,
        [bot.id, weekAgo, today],
      );
      await d.notify(
        bot.follower_id,
        msgWeekly({ equity, budget, hwm, weekStart: ws ? num(ws.last_equity_usdt) : null, maxDd, exposure: book.openCostBasis, fees: num(f[0]?.fees), orders: num(f[0]?.n), days: e.length,
                    regimeOn: (await q(`SELECT regime_on FROM rotation_decisions WHERE subscription_id=$1 AND status<>'SKIPPED' ORDER BY day_utc DESC LIMIT 1`, [bot.id])).rows[0]?.regime_on ?? null }),
      );
    }
  }
  return res;
}
