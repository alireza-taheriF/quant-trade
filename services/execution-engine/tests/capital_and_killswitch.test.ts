import { describe, expect, it } from "vitest";
import { changeStage, sizePosition, usedNotional } from "../src/capital";
import { botEquity, evaluateRisk, initialState, resumeState, unrealizedPnl } from "../src/riskmonitor";

const T0 = new Date("2026-12-10T08:00:00Z");
const LIMITS = { killDrawdownPct: 10, dailyStopPct: 5 };

describe("staged capital cap", () => {
  const base = { budgetUsdt: 1000, botEquityUsdt: 1000, open: [], sizePct: 20, leverage: 1, maxLeverage: 1, accountFreeUsdt: 10_000 };

  it("sizes from the bot budget, not the account balance", () => {
    const r = sizePosition(base);
    expect(r).toMatchObject({ ok: true, marginUsdt: 200 });
  });

  it("never lets total exposure exceed the budget", () => {
    const open = Array.from({ length: 4 }, () => ({ marginUsdt: 200, leverage: 1 }));
    const r = sizePosition({ ...base, open });
    expect(r).toMatchObject({ ok: true, marginUsdt: 200, freeBudgetUsdt: 200 });
    const full = sizePosition({ ...base, open: [...open, { marginUsdt: 200, leverage: 1 }] });
    expect(full).toMatchObject({ ok: false, reason: "BUDGET_EXHAUSTED" });
  });

  it("clips the last order to the remaining budget", () => {
    const r = sizePosition({ ...base, sizePct: 50, open: [{ marginUsdt: 900, leverage: 1 }] });
    expect(r).toMatchObject({ ok: true, marginUsdt: 100 });
  });

  it("shrinks with losses: base = min(budget, bot equity); profits do not raise the budget", () => {
    expect(sizePosition({ ...base, botEquityUsdt: 800 })).toMatchObject({ ok: true, marginUsdt: 160 });
    expect(sizePosition({ ...base, botEquityUsdt: 1500 })).toMatchObject({ ok: true, marginUsdt: 200 });
  });

  it("caps notional with leverage", () => {
    const lev = { ...base, leverage: 3, maxLeverage: 2, sizePct: 100 };
    const r = sizePosition(lev);
    expect(r).toMatchObject({ ok: true, marginUsdt: 1000, leverage: 2 });
    expect(usedNotional([{ marginUsdt: 1000, leverage: 2 }])).toBe(2000);
    expect(sizePosition({ ...lev, open: [{ marginUsdt: 1000, leverage: 2 }] })).toMatchObject({ ok: false, reason: "BUDGET_EXHAUSTED" });
  });

  it("respects the real free balance of the account", () => {
    expect(sizePosition({ ...base, accountFreeUsdt: 50 })).toMatchObject({ ok: true, marginUsdt: 50 });
    expect(sizePosition({ ...base, accountFreeUsdt: 0 })).toMatchObject({ ok: false, reason: "ACCOUNT_INSUFFICIENT" });
    expect(sizePosition({ ...base, accountFreeUsdt: 3 })).toMatchObject({ ok: false, reason: "BELOW_MIN_ORDER" });
  });

  it("stage changes: one step up, manual, only when active and funded; down anytime", () => {
    const ctx = { accountTotalUsdt: 10_000, botActive: true };
    expect(changeStage(1000, 2500, ctx)).toMatchObject({ ok: true, to: 2500 });
    expect(changeStage(1000, 5000, ctx)).toMatchObject({ ok: false, reason: "SKIPS_A_STAGE" });
    expect(changeStage(1000, 3000, ctx)).toMatchObject({ ok: false, reason: "NOT_A_STAGE" });
    expect(changeStage(2500, 5000, { ...ctx, accountTotalUsdt: 4000 })).toMatchObject({ ok: false, reason: "ACCOUNT_TOO_SMALL" });
    expect(changeStage(1000, 2500, { ...ctx, botActive: false })).toMatchObject({ ok: false, reason: "BOT_PAUSED" });
    expect(changeStage(5000, 1000, { accountTotalUsdt: 0, botActive: false })).toMatchObject({ ok: true, to: 1000 });
  });
});

describe("equity", () => {
  it("includes realized and unrealized PnL net of estimated exit cost", () => {
    const e = botEquity({
      budgetUsdt: 1000,
      realizedNetPnlUsdt: -30,
      open: [{ side: "LONG", qty: 2, entryPrice: 100, markPrice: 90 }, { side: "SHORT", qty: 1, entryPrice: 50, markPrice: 40 }],
      exitCostRate: 0.0015,
    });
    // LONG: −20 − 0.27 ؛ SHORT: +10 − 0.06
    expect(e.unrealized).toBeCloseTo(-10.33, 6);
    expect(e.equity).toBeCloseTo(959.67, 6);
    expect(e.complete).toBe(true);
  });

  it("flags missing prices as incomplete", () => {
    expect(unrealizedPnl([{ side: "LONG", qty: 1, entryPrice: 1, markPrice: null }], 0).complete).toBe(false);
  });
});

describe("kill switch (10% from high-water mark)", () => {
  it("tracks the HWM and kills at exactly 10% below it, counting unrealized losses", () => {
    let s = initialState(1000, T0);
    let d = evaluateRisk(s, { equity: 1200, unrealized: 0, complete: true }, LIMITS, T0);
    expect(d.action).toBe("NONE");
    expect(d.state.hwm).toBe(1200);
    s = d.state;
    // ۱۰۸۱ = ۹٫۹۲٪ زیر اوج ۱۲۰۰ (هنوز Kill نه)؛ مبنای روزانه ۱۰۰۰ است پس روزانه +۸٫۱٪
    d = evaluateRisk(s, { equity: 1081, unrealized: -119, complete: true }, LIMITS, T0);
    expect(d.action).toBe("NONE");
    d = evaluateRisk(d.state, { equity: 1080, unrealized: -120, complete: true }, LIMITS, T0);
    expect(d.action).toBe("KILL");
    expect(d.drawdownPct).toBeCloseTo(10, 9);
  });

  it("does not kill on incomplete prices but blocks new entries", () => {
    const s = initialState(1000, T0);
    const d = evaluateRisk(s, { equity: 500, unrealized: -500, complete: false }, LIMITS, T0);
    expect(d.action).toBe("BLOCK_NEW");
    expect(d.reason).toBe("INCOMPLETE_PRICES");
    expect(d.state.hwm).toBe(1000);
  });

  it("an incomplete reading never raises the HWM", () => {
    const d = evaluateRisk(initialState(1000, T0), { equity: 5000, unrealized: 0, complete: false }, LIMITS, T0);
    expect(d.state.hwm).toBe(1000);
  });

  it("manual resume resets HWM to current equity so it does not instantly re-trigger", () => {
    const s = resumeState(880, T0);
    expect(evaluateRisk(s, { equity: 880, unrealized: 0, complete: true }, LIMITS, T0).action).toBe("NONE");
    expect(evaluateRisk(s, { equity: 792, unrealized: 0, complete: true }, LIMITS, T0).action).toBe("KILL");
  });
});

describe("daily loss limit (5%, realized + unrealized)", () => {
  it("blocks new entries for the rest of the UTC day once equity is 5% below the day start", () => {
    let d = evaluateRisk(initialState(1000, T0), { equity: 960, unrealized: -40, complete: true }, LIMITS, T0);
    expect(d.action).toBe("NONE");
    d = evaluateRisk(d.state, { equity: 950, unrealized: -50, complete: true }, LIMITS, T0);
    expect(d.action).toBe("BLOCK_NEW");
    expect(d.dailyJustTriggered).toBe(true);
    // بهبود در همان روز قفل را باز نمی‌کند و هشدار تکرار نمی‌شود
    d = evaluateRisk(d.state, { equity: 999, unrealized: -1, complete: true }, LIMITS, new Date("2026-12-10T20:00:00Z"));
    expect(d.action).toBe("BLOCK_NEW");
    expect(d.dailyJustTriggered).toBe(false);
    // روز بعد: مبنای جدید و قفل باز
    d = evaluateRisk(d.state, { equity: 990, unrealized: 0, complete: true }, LIMITS, new Date("2026-12-11T00:01:00Z"));
    expect(d.action).toBe("NONE");
    expect(d.state.dayStartEquity).toBe(990);
  });

  it("kill takes precedence over the daily limit", () => {
    const d = evaluateRisk(initialState(1000, T0), { equity: 890, unrealized: -110, complete: true }, LIMITS, T0);
    expect(d.action).toBe("KILL");
  });
});

describe("telegram notifier", () => {
  it("sends to the linked chat and reports failure without throwing", async () => {
    const { telegramNotifier } = await import("../src/worker");
    const calls: string[] = [];
    const q = async () => ({ rows: [{ telegram_chat_id: 42 }] });
    const ok = await telegramNotifier(q, "T", (async (url: string, init: any) => (calls.push(url + " " + init.body), { ok: true })) as any)("u", "🛑 test");
    expect(ok).toBe(true);
    expect(calls[0]).toContain("/botT/sendMessage");
    expect(calls[0]).toContain('"chat_id":"42"');
    const bad = await telegramNotifier(q, "T", (async () => { throw new Error("net"); }) as any)("u", "x");
    expect(bad).toBe(false);
    expect(await telegramNotifier(async () => ({ rows: [] }), "T")("u", "x")).toBe(false);
  });
});
