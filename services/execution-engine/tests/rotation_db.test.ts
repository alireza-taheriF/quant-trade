/**
 * آزمون یکپارچه اجرای VT20 با Postgres واقعی و PaperExchange (فقط با TEST_DATABASE_URL).
 */
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import pg from "pg";
import { paperVenue, runOnce, type Bot, type RunnerDeps } from "../src/runner";
import { msgWeekly } from "../src/rotation";
import type { Quote } from "../src/paper";

const URL = process.env.TEST_DATABASE_URL;
const d = URL ? describe : describe.skip;

d("VT20 rotation executor (Postgres + Paper)", () => {
  const client = new pg.Client({ connectionString: URL });
  const query = (s: string, p?: unknown[]) => client.query(s, p as unknown[]);
  const prices: Record<string, number> = {};
  const feed = async (sym: string): Promise<Quote> => {
    const p = prices[sym];
    if (!p) throw new Error("no price");
    return { bid: p, ask: p, last: p };
  };
  const sent: string[] = [];
  let now = new Date("2026-12-15T00:20:00Z"); // سه‌شنبه
  const deps: RunnerDeps = {
    query,
    venueFor: (bot: Bot) => paperVenue(query, bot, feed, Number(bot.capital_budget_usdt)),
    notify: async (_u, text) => (sent.push(text), true),
    now: () => now,
  };
  let user = "";
  let bot = "";
  const day = () => now.toISOString().slice(0, 10);

  async function decision(orders: Array<{ symbol: string; side: "BUY" | "SELL"; qty?: number | null; notional?: number; ref: number; reason: string }>, extra: Record<string, unknown> = {}) {
    await query(
      `INSERT INTO rotation_decisions (subscription_id, day_utc, regime_on, regime_changed, rebalance, exposure, scale, data_last_day, strategy_sha256)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$2::date - 1,'testsha')`,
      [bot, day(), extra.regime_on ?? true, extra.regime_changed ?? null, extra.rebalance ?? true, extra.exposure ?? 0.3, extra.scale ?? 0.5],
    );
    let i = 0;
    for (const o of orders) {
      await query(
        `INSERT INTO rotation_orders (subscription_id, day_utc, seq, symbol, side, qty, notional_usdt, ref_price, reason, client_order_id)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)`,
        [bot, day(), i, o.symbol, o.side, o.qty ?? null, o.notional ?? null, o.ref, o.reason, `vt-${bot.slice(0, 8)}-${day()}-${i}`],
      );
      i++;
    }
  }
  const ledger = async () => (await query(`SELECT symbol, qty::float, status, close_source, net_pnl_usd::float, fees_usd::float FROM trades_ledger WHERE subscription_id=$1 ORDER BY opened_at, client_order_id`, [bot])).rows;
  const ordersOf = async () => (await query(`SELECT seq, status, error, fill_qty::float FROM rotation_orders WHERE subscription_id=$1 ORDER BY day_utc, seq`, [bot])).rows;
  const subStatus = async () => (await query(`SELECT status, paused_reason FROM copy_subscriptions WHERE id=$1`, [bot])).rows[0];
  const paper = async () => (await query(`SELECT state FROM paper_accounts WHERE subscription_id=$1`, [bot])).rows[0]?.state;

  beforeAll(async () => client.connect());
  afterAll(async () => client.end());
  beforeEach(async () => {
    await query(`TRUNCATE users, bot_signals CASCADE`);
    user = (await query(`INSERT INTO users (email, password_hash) VALUES ('v@t.20','x') RETURNING id`)).rows[0].id;
    bot = (
      await query(
        `INSERT INTO copy_subscriptions (follower_id, source_type, capital_budget_usdt, exec_mode, market_type, strategy_key, max_leverage)
         VALUES ($1,'AUTO_BOT',1000,'PAPER','SPOT','VT20',1) RETURNING id`,
        [user],
      )
    ).rows[0].id;
    sent.length = 0;
    now = new Date("2026-12-15T00:20:00Z");
    for (const k of Object.keys(prices)) delete prices[k];
    Object.assign(prices, { "SOL/USDT": 100, "ETH/USDT": 2000, "BTC/USDT": 50000 });
  });

  it("executes a decision once: start + regime-on + rebalance messages, ledger == paper, no duplicates", async () => {
    await decision(
      [
        { symbol: "SOL/USDT", side: "BUY", notional: 200, ref: 100, reason: "ENTER" },
        { symbol: "ETH/USDT", side: "BUY", notional: 100, ref: 2000, reason: "ENTER" },
      ],
      { regime_changed: "ON" },
    );
    const r1 = await runOnce(deps);
    expect(r1[0].action).toBe("NONE");
    expect(r1[0].executed).toBe(2);
    const l = await ledger();
    expect(l.map((x) => x.symbol)).toEqual(["SOL/USDT", "ETH/USDT"]);
    expect(l[0].qty * 100).toBeCloseTo(200 / 1.0005, 4); // ارزش پرشده ≈ مبلغ (لغزش ۰٫۰۵٪ از قبل کسر)
    const st = await paper();
    expect(st.cashUsdt).toBeCloseTo(1000 - 300 * 1.001, 3);
    expect(sent.some((m) => m.includes("شروع Paper Trading"))).toBe(true);
    expect(sent.some((m) => m.includes("رژیم بازار روشن شد"))).toBe(true);
    expect(sent.some((m) => m.includes("Rebalance هفتگی"))).toBe(true);
    // تیک دوباره: هیچ سفارش تازه‌ای
    sent.length = 0;
    const r2 = await runOnce(deps);
    expect(r2[0].executed).toBe(0);
    expect((await ledger()).length).toBe(2);
    expect(sent.length).toBe(0);
    const dec = (await query(`SELECT status, summary FROM rotation_decisions WHERE subscription_id=$1`, [bot])).rows[0];
    expect(dec.status).toBe("DONE");
    expect(dec.summary.cost_per_side).toBeCloseTo(0.0015, 4);
  });

  it("partial trim splits the lot FIFO, full rotate closes the rest; accounting stays reconciled", async () => {
    await decision([{ symbol: "SOL/USDT", side: "BUY", notional: 300, ref: 100, reason: "ENTER" }]);
    await runOnce(deps);
    now = new Date("2026-12-22T00:20:00Z");
    prices["SOL/USDT"] = 120;
    const held = (await ledger())[0].qty;
    await decision([{ symbol: "SOL/USDT", side: "SELL", qty: held / 3, ref: 120, reason: "TRIM" }]);
    const r = await runOnce(deps);
    expect(r[0].action).toBe("NONE"); // تطبیق حسابداری سالم ماند
    let l = await ledger();
    expect(l.length).toBe(2);
    const open = l.find((x) => x.status === "OPEN")!;
    const closed = l.find((x) => x.status === "CLOSED")!;
    expect(open.qty).toBeCloseTo((2 * held) / 3, 6);
    expect(closed.close_source).toBe("TRIM");
    expect(closed.net_pnl_usd).toBeGreaterThan(0);
    now = new Date("2026-12-23T00:20:00Z");
    await decision([{ symbol: "SOL/USDT", side: "SELL", qty: null, ref: 120, reason: "ROTATE" }]);
    expect((await runOnce(deps))[0].action).toBe("NONE");
    l = await ledger();
    expect(l.every((x) => x.status === "CLOSED")).toBe(true);
    const st = await paper();
    expect(Object.keys(st.holdings)).toEqual([]);
  });

  it("yesterday's pending orders expire instead of executing late", async () => {
    await decision([{ symbol: "SOL/USDT", side: "BUY", notional: 200, ref: 100, reason: "ENTER" }]);
    now = new Date("2026-12-16T00:20:00Z");
    await runOnce(deps);
    expect((await ordersOf())[0]).toMatchObject({ status: "SKIPPED", error: "EXPIRED" });
    expect((await ledger()).length).toBe(0);
  });

  it("alerts once when today's decision is missing after 02:00 UTC", async () => {
    now = new Date("2026-12-15T02:05:00Z");
    await runOnce(deps);
    await runOnce(deps);
    expect(sent.filter((m) => m.includes("تصمیم امروز VT20 ثبت نشده")).length).toBe(1);
  });

  it("budget cap and cash cap limit buys; price guard rejects a moved market", async () => {
    await decision([
      { symbol: "SOL/USDT", side: "BUY", notional: 900, ref: 100, reason: "ENTER" },
      { symbol: "ETH/USDT", side: "BUY", notional: 500, ref: 2000, reason: "ENTER" },
      { symbol: "BTC/USDT", side: "BUY", notional: 50, ref: 40000, reason: "ENTER" },
    ]);
    await runOnce(deps);
    const o = await ordersOf();
    expect(o[0].status).toBe("FILLED");
    expect(o[1].status).toBe("FILLED"); // باقی‌مانده نقد
    expect(o[2]).toMatchObject({ status: "FAILED" });
    expect(o[2].error).toContain("PRICE_MOVED");
    const cost = (await ledger()).reduce((s, x) => s + x.qty * (x.symbol === "SOL/USDT" ? 100 : 2000), 0);
    expect(cost).toBeLessThanOrEqual(1000);
  });

  it("kill switch at 10% from HWM closes all lots and pauses the bot", async () => {
    await decision([{ symbol: "SOL/USDT", side: "BUY", notional: 900, ref: 100, reason: "ENTER" }]);
    await runOnce(deps);
    now = new Date("2026-12-15T05:00:00Z");
    prices["SOL/USDT"] = 85; // −۱۵٪ روی ۹۰٪ سرمایه ≈ −۱۳٪
    const r = await runOnce(deps);
    expect(r[0].action).toBe("KILL");
    expect((await subStatus()).status).toBe("PAUSED_RISK");
    expect((await ledger()).every((x) => x.status === "CLOSED" && x.close_source === "KILL_SWITCH")).toBe(true);
    expect(sent.some((m) => m.includes("Kill Switch"))).toBe(true);
  });

  it("daily loss limit: sells run, buys are skipped", async () => {
    await decision([{ symbol: "SOL/USDT", side: "BUY", notional: 800, ref: 100, reason: "ENTER" }]);
    await runOnce(deps);
    now = new Date("2026-12-16T00:05:00Z");
    await runOnce(deps); // شروع روز تازه
    prices["SOL/USDT"] = 93; // −۷٪ × ۸۰٪ ≈ −۵٫۶٪ در روز، کمتر از Kill
    now = new Date("2026-12-16T00:20:00Z");
    const held = (await ledger())[0].qty;
    await decision([
      { symbol: "SOL/USDT", side: "SELL", qty: held / 2, ref: 93, reason: "TRIM" },
      { symbol: "ETH/USDT", side: "BUY", notional: 100, ref: 2000, reason: "ENTER" },
    ]);
    await runOnce(deps);
    const o = (await ordersOf()).filter((x) => x.seq >= 0).slice(-2);
    expect(o[0].status).toBe("FILLED");
    expect(o[1].status).toBe("SKIPPED");
    expect(o[1].error).toContain("RISK_");
  });

  it("accounting mismatch pauses the bot immediately", async () => {
    await decision([{ symbol: "SOL/USDT", side: "BUY", notional: 200, ref: 100, reason: "ENTER" }]);
    await runOnce(deps);
    const st = await paper();
    st.cashUsdt += 5;
    await query(`UPDATE paper_accounts SET state=$2 WHERE subscription_id=$1`, [bot, JSON.stringify(st)]);
    now = new Date("2026-12-15T00:30:00Z");
    const r = await runOnce(deps);
    expect(r[0].detail).toContain("ACCOUNTING_MISMATCH");
    expect((await subStatus()).paused_reason).toContain("ACCOUNTING_MISMATCH");
    expect(sent.some((m) => m.includes("عدم تطابق حسابداری"))).toBe(true);
  });

  it("weekly report on Monday once", async () => {
    now = new Date("2026-12-14T00:20:00Z"); // دوشنبه
    await decision([], { rebalance: false });
    await runOnce(deps);
    await runOnce(deps);
    expect(sent.filter((m) => m.includes("گزارش هفتگی")).length).toBe(1);
    expect(msgWeekly({ equity: 1050, budget: 1000, hwm: 1080, weekStart: 1000, maxDd: 0.04, exposure: 300, fees: 1.2, orders: 6, days: 14 })).toContain("+5.00٪");
  });
});

describe("telegram message set", () => {
  it("renders every VT20 message type without errors", async () => {
    const { sampleMessages } = await import("../scripts/telegram_test");
    const m = sampleMessages();
    expect(m.length).toBe(9);
    expect(m.join("\n")).toMatch(/شروع Paper Trading[\s\S]*رژیم بازار روشن[\s\S]*Rebalance هفتگی[\s\S]*حد ضرر متحرک: PEPE[\s\S]*رژیم بازار خاموش[\s\S]*گزارش هفتگی[\s\S]*Kill Switch[\s\S]*متوقف شد/);
    expect(m.every((x) => x.length < 4096)).toBe(true);
  });
  it("telegramNotifier posts to the linked chat with the token", async () => {
    const { telegramNotifier } = await import("../src/worker");
    const calls: Array<{ url: string; body: any }> = [];
    const fake = (async (url: string, init: any) => (calls.push({ url, body: JSON.parse(init.body) }), { ok: true })) as unknown as typeof fetch;
    const q = async () => ({ rows: [{ telegram_chat_id: 42 }] });
    const ok = await telegramNotifier(q, "T0K", fake)("u", "سلام");
    expect(ok).toBe(true);
    expect(calls[0].url).toBe("https://api.telegram.org/botT0K/sendMessage");
    expect(calls[0].body).toEqual({ chat_id: "42", text: "سلام" });
  });
});

describe("live venue + rotation", () => {
  it("a LIVE rotation bot never polls exchange closures (its own sells would be double-counted)", async () => {
    const { runBot } = await import("../src/runner");
    let polled = 0;
    const venue = {
      mode: "LIVE" as const, exitCostRate: 0.0015, client: {} as any,
      pollClosures: async () => (polled++, []), entryFeeUsd: () => 0, exitFeeUsd: () => 0, persist: async () => {},
    };
    const q = async (sql: string) => {
      if (sql.includes("FROM trades_ledger") && sql.includes("status = 'OPEN'")) return { rows: [] };
      throw new Error("stop-after-poll");
    };
    const bot = { id: "b", strategy_key: "VT20", status: "ACTIVE", capital_budget_usdt: 1000 } as any;
    await expect(runBot({ query: q as any, venueFor: async () => venue as any, notify: async () => true }, bot)).rejects.toThrow("stop-after-poll");
    expect(polled).toBe(0);
  });
});

describe("free deployment helpers", () => {
  it("binance public client uses data-api.binance.vision and spot-only markets", async () => {
    const { publicClientConfig } = await import("../src/worker");
    const c = publicClientConfig("binance", "SPOT") as any;
    expect(c.urls.api.public).toBe("https://data-api.binance.vision/api/v3");
    expect(c.options.fetchMarkets.types).toEqual(["spot"]);
    const ccxt = (await import("ccxt")).default as any;
    const ex = new ccxt.binance(c);
    expect(ex.urls.api.public).toBe("https://data-api.binance.vision/api/v3");
    expect((publicClientConfig("bingx", "SPOT") as any).urls).toBeUndefined();
  });
  it("telegram falls back to TELEGRAM_CHAT_ID when the user has no linked chat", async () => {
    const { telegramNotifier } = await import("../src/worker");
    const calls: any[] = [];
    const fake = (async (_u: string, init: any) => (calls.push(JSON.parse(init.body)), { ok: true })) as unknown as typeof fetch;
    const ok = await telegramNotifier(async () => ({ rows: [] }), "T", fake, "777")("u", "x");
    expect(ok).toBe(true);
    expect(calls[0].chat_id).toBe("777");
    expect(await telegramNotifier(async () => ({ rows: [] }), "T", fake, undefined)("u", "x")).toBe(false);
  });
});
