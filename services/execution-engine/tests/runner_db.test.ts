/**
 * آزمون یکپارچه حلقه اجرا با Postgres واقعی و PaperExchange.
 * فقط با TEST_DATABASE_URL اجرا می‌شود (دیتابیس با schema/settlement/auth/watchlist/phase2).
 */
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import pg from "pg";
import { paperVenue, runOnce, type Bot, type RunnerDeps } from "../src/runner";
import type { Quote } from "../src/paper";

const URL = process.env.TEST_DATABASE_URL;
const d = URL ? describe : describe.skip;

d("runner + paper (Postgres)", () => {
  const client = new pg.Client({ connectionString: URL });
  const query = (s: string, p?: unknown[]) => client.query(s, p as unknown[]);
  const prices: Record<string, number> = {};
  const feed = async (sym: string): Promise<Quote> => {
    const p = prices[sym];
    if (!p) throw new Error("no price");
    return { bid: p * 0.9999, ask: p * 1.0001, last: p };
  };
  const sent: string[] = [];
  let now = new Date("2026-12-10T08:00:00Z");
  const deps: RunnerDeps = {
    query,
    venueFor: (bot: Bot) => paperVenue(query, bot, feed, 10_000),
    notify: async (_u, text) => (sent.push(text), true),
    now: () => now,
  };
  let user = "";
  let bot = "";

  const signal = (symbol: string, price: number, sl: number, tp: number, side = "LONG", sizePct = 20) =>
    query(
      `INSERT INTO bot_signals (strategy_key, symbol, side, signal_price, stop_loss, take_profit, size_pct, expires_at, created_at)
       VALUES ('t1', $1, $2, $3, $4, $5, $6, $7, $8)`,
      [symbol, side, price, sl, tp, sizePct, new Date(now.getTime() + 3600_000), now],
    );
  const trades = async () => (await query(`SELECT * FROM trades_ledger WHERE subscription_id = $1 ORDER BY opened_at, symbol`, [bot])).rows;
  const status = async () => (await query(`SELECT status, paused_reason FROM copy_subscriptions WHERE id = $1`, [bot])).rows[0];

  beforeAll(async () => {
    await client.connect();
  });
  afterAll(async () => {
    await client.end();
  });
  beforeEach(async () => {
    await query(`TRUNCATE users, bot_signals CASCADE`);
    user = (await query(`INSERT INTO users (email, password_hash) VALUES ('p@q.r','x') RETURNING id`)).rows[0].id;
    bot = (
      await query(
        `INSERT INTO copy_subscriptions (follower_id, source_type, capital_budget_usdt, exec_mode, market_type, strategy_key, max_leverage)
         VALUES ($1, 'AUTO_BOT', 1000, 'PAPER', 'SPOT', 't1', 1) RETURNING id`,
        [user],
      )
    ).rows[0].id;
    sent.length = 0;
    now = new Date("2026-12-10T08:00:00Z");
    for (const k of Object.keys(prices)) delete prices[k];
  });

  it("executes a signal with 0.1% fee + 0.05% slippage and books the take-profit net of costs", async () => {
    prices["BTC/USDT"] = 100;
    await signal("BTC/USDT", 100, 95, 110);
    const r1 = await runOnce(deps);
    expect(r1[0]).toMatchObject({ action: "NONE", executed: 1 });
    let [t] = await trades();
    expect(Number(t.margin_usd)).toBe(200); // ۲۰٪ از بودجه ۱۰۰۰، نه از موجودی ۱۰٬۰۰۰
    const entry = 100 * 1.0001 * 1.0005;
    expect(Number(t.entry_price)).toBeCloseTo(entry, 6);
    expect(Number(t.fees_usd)).toBeCloseTo(Number(t.qty) * entry * 0.001, 6);
    prices["BTC/USDT"] = 111;
    now = new Date(now.getTime() + 60_000);
    await runOnce(deps);
    [t] = await trades();
    expect(t.status).toBe("CLOSED");
    expect(t.close_source).toBe("TAKE_PROFIT");
    const exit = 110 * (1 - 0.0005);
    expect(Number(t.exit_price)).toBeCloseTo(exit, 6);
    const q = Number(t.qty);
    const expected = (exit - entry) * q - q * entry * 0.001 - q * exit * 0.001;
    expect(Number(t.net_pnl_usd)).toBeCloseTo(expected, 5);
    // رفت‌وبرگشت هزینه ≈ ۰٫۳٪ ارزش
    const costPct = ((entry / 100 - 1) + (1 - exit / 110) + 0.002) * 100;
    expect(costPct).toBeGreaterThan(0.29);
  });

  it("caps total exposure at the bot budget: 6 signals × 20% → 5 trades, 6th BUDGET_EXHAUSTED", async () => {
    const syms = ["BTC/USDT", "ETH/USDT", "SOL/USDT", "XRP/USDT", "ADA/USDT", "DOT/USDT"];
    for (const s of syms) {
      prices[s] = 10;
      await signal(s, 10, 9, 12);
    }
    await runOnce(deps);
    const ts = await trades();
    expect(ts).toHaveLength(5);
    expect(ts.reduce((s: number, t: any) => s + Number(t.margin_usd), 0)).toBeCloseTo(1000, 2);
    const runs = (await query(`SELECT outcome FROM bot_signal_runs WHERE subscription_id = $1`, [bot])).rows.map((r) => r.outcome);
    expect(runs.filter((o) => o === "BUDGET_EXHAUSTED")).toHaveLength(1);
    // حساب Paper ۱۰٬۰۰۰ دارد؛ ربات فقط ~۱۰۰۰ مصرف کرده
    const st = (await query(`SELECT state FROM paper_accounts WHERE subscription_id = $1`, [bot])).rows[0].state;
    expect(st.cashUsdt).toBeGreaterThan(8990);
  });

  it("kill switch: 10% below HWM including unrealized → closes the bot's positions, pauses, alerts, needs manual resume", async () => {
    // ۵ پوزیشن هرکدام ۲۰۰ دلار → کل بودجه درگیر
    const syms = ["BTC/USDT", "ETH/USDT", "SOL/USDT", "XRP/USDT", "ADA/USDT"];
    for (const s of syms) {
      prices[s] = 10;
      await signal(s, 10, 5, 20); // حد ضرر دور، تا فقط Kill Switch ببندد
    }
    await runOnce(deps);
    expect(await trades()).toHaveLength(5);
    // افت ۹٪ همه → Equity حدود ۹۰۵ (با هزینه‌ها) → هنوز زیر ۱۰٪ از اوج نه
    for (const s of syms) prices[s] = 9.2;
    now = new Date(now.getTime() + 60_000);
    let r = await runOnce(deps);
    expect(r[0].action).not.toBe("KILL");
    // افت بیشتر → Kill
    for (const s of syms) prices[s] = 8.9;
    now = new Date(now.getTime() + 60_000);
    r = await runOnce(deps);
    expect(r[0].action).toBe("KILL");
    const ts = await trades();
    expect(ts.every((t: any) => t.status === "CLOSED" && t.close_source === "KILL_SWITCH")).toBe(true);
    expect(await status()).toMatchObject({ status: "PAUSED_RISK" });
    expect(sent.some((m) => m.includes("Kill Switch"))).toBe(true);
    const ev = (await query(`SELECT kind FROM bot_risk_events WHERE subscription_id = $1`, [bot])).rows.map((x) => x.kind);
    expect(ev).toContain("KILL_SWITCH");
    // دارایی‌ها واقعاً در Paper فروخته شده‌اند
    const st = (await query(`SELECT state FROM paper_accounts WHERE subscription_id = $1`, [bot])).rows[0].state;
    expect(Object.keys(st.holdings)).toHaveLength(0);
    // ربات متوقف: سیگنال جدید اجرا نمی‌شود
    prices["DOT/USDT"] = 10;
    await signal("DOT/USDT", 10, 9, 12);
    now = new Date(now.getTime() + 60_000);
    r = await runOnce(deps);
    expect(r).toHaveLength(0);
    expect(await trades()).toHaveLength(5);
  });

  it("daily loss limit (realized + unrealized ≥ 5%) blocks new entries until the next UTC day", async () => {
    prices["BTC/USDT"] = 10;
    prices["ETH/USDT"] = 10;
    await signal("BTC/USDT", 10, 5, 20, "LONG", 50);
    await runOnce(deps);
    // ضرر باز روی ۵۰۰ دلار: افت ۱۲٪ → حدود −۶٪ ربات، زیر ۱۰٪ Kill
    prices["BTC/USDT"] = 8.8;
    now = new Date(now.getTime() + 60_000);
    let r = await runOnce(deps);
    expect(r[0].action).toBe("BLOCK_NEW");
    expect(sent.some((m) => m.includes("سقف ضرر روزانه"))).toBe(true);
    await signal("ETH/USDT", 10, 9, 12);
    now = new Date(now.getTime() + 60_000);
    await runOnce(deps);
    const runs = (await query(`SELECT outcome FROM bot_signal_runs WHERE subscription_id = $1 ORDER BY created_at`, [bot])).rows.map((x) => x.outcome);
    expect(runs.at(-1)).toBe("SKIPPED_DAILY_LOSS_LIMIT");
    // روز بعد: باز
    now = new Date("2026-12-11T00:05:00Z");
    await signal("ETH/USDT", 10, 9, 12);
    r = await runOnce(deps);
    expect(r[0]).toMatchObject({ action: "NONE", executed: 1 });
  });
});
