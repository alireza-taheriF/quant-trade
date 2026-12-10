/**
 * سقف سرمایه فعال پله‌ای (Staged Capital Cap).
 *
 * هر ربات یک بودجه دارد (۱۰۰۰ → ۲۵۰۰ → ۵۰۰۰ USDT) که مستقل از موجودی حساب صرافی است.
 * - اندازه هر ورود = size_pct از Equity ربات، بریده‌شده به بودجه آزاد (بودجه − اکسپوژر باز).
 * - مجموع ارزش اسمی پوزیشن‌های باز ربات (margin × leverage) هرگز از بودجه × سقف اهرم بیشتر نمی‌شود.
 * - اگر موجودی واقعی حساب کمتر از نیاز باشد، اندازه به موجودی آزاد حساب هم بریده می‌شود.
 * - بالا بردن پله فقط دستی و فقط یک پله در هر بار؛ پایین آوردن هر زمان مجاز است.
 */

export const CAPITAL_STAGES = [1000, 2500, 5000] as const;
export type CapitalStage = (typeof CAPITAL_STAGES)[number];

export interface OpenExposure {
  marginUsdt: number;
  leverage: number;
}

export interface SizingInput {
  budgetUsdt: number;
  /** Equity فعلی ربات (بودجه + PnL). اگر ربات ضرر کرده باشد، اندازه هم کوچک می‌شود. */
  botEquityUsdt: number;
  open: OpenExposure[];
  sizePct: number;
  leverage: number;
  maxLeverage: number;
  /** موجودی آزاد USDT حساب صرافی (یا Paper) */
  accountFreeUsdt: number;
  minOrderUsdt?: number;
}

export type SizingResult =
  | { ok: true; marginUsdt: number; leverage: number; freeBudgetUsdt: number }
  | { ok: false; reason: "BUDGET_EXHAUSTED" | "ACCOUNT_INSUFFICIENT" | "BELOW_MIN_ORDER" | "INVALID_INPUT"; freeBudgetUsdt: number };

const floor2 = (x: number) => Math.floor(x * 100) / 100;

export function usedNotional(open: OpenExposure[]): number {
  return open.reduce((s, p) => s + Math.max(0, p.marginUsdt) * Math.max(1, p.leverage), 0);
}

export function usedMargin(open: OpenExposure[]): number {
  return open.reduce((s, p) => s + Math.max(0, p.marginUsdt), 0);
}

/** اندازه مارجین ورود جدید با رعایت بودجه، اکسپوژر باز و موجودی واقعی حساب. */
export function sizePosition(i: SizingInput): SizingResult {
  if (!(i.budgetUsdt > 0) || !(i.sizePct > 0) || !Number.isFinite(i.botEquityUsdt)) {
    return { ok: false, reason: "INVALID_INPUT", freeBudgetUsdt: 0 };
  }
  const lev = Math.max(1, Math.floor(Math.min(i.leverage, i.maxLeverage)));
  // مبنای سرمایه: کمترِ بودجه و Equity ربات. سود ربات بودجه را خودکار بزرگ نمی‌کند؛ فقط پله دستی.
  const base = Math.min(i.budgetUsdt, Math.max(0, i.botEquityUsdt));
  const freeMargin = Math.max(0, base - usedMargin(i.open));
  const freeNotional = Math.max(0, base * Math.max(1, i.maxLeverage) - usedNotional(i.open));
  const freeBudgetUsdt = floor2(Math.min(freeMargin, freeNotional / lev));
  if (freeBudgetUsdt <= 0) return { ok: false, reason: "BUDGET_EXHAUSTED", freeBudgetUsdt: 0 };
  let margin = Math.min(base * Math.min(100, i.sizePct) / 100, freeBudgetUsdt);
  if (margin > i.accountFreeUsdt) {
    margin = Math.max(0, i.accountFreeUsdt);
    if (margin <= 0) return { ok: false, reason: "ACCOUNT_INSUFFICIENT", freeBudgetUsdt };
  }
  margin = floor2(margin);
  if (margin * lev < (i.minOrderUsdt ?? 5)) return { ok: false, reason: "BELOW_MIN_ORDER", freeBudgetUsdt };
  return { ok: true, marginUsdt: margin, leverage: lev, freeBudgetUsdt };
}

export type StageChange =
  | { ok: true; from: number; to: CapitalStage }
  | { ok: false; reason: "NOT_A_STAGE" | "SKIPS_A_STAGE" | "ACCOUNT_TOO_SMALL" | "BOT_PAUSED" | "UNCHANGED" };

/**
 * تغییر پله سرمایه. افزایش فقط یک پله در هر بار، فقط وقتی ربات فعال است، و فقط اگر
 * موجودی حساب دست‌کم برابر بودجه جدید باشد. کاهش همیشه مجاز است (حتی در حالت توقف).
 */
export function changeStage(current: number, target: number, ctx: { accountTotalUsdt: number; botActive: boolean }): StageChange {
  if (!(CAPITAL_STAGES as readonly number[]).includes(target)) return { ok: false, reason: "NOT_A_STAGE" };
  if (target === current) return { ok: false, reason: "UNCHANGED" };
  if (target > current) {
    if (!ctx.botActive) return { ok: false, reason: "BOT_PAUSED" };
    const iCur = (CAPITAL_STAGES as readonly number[]).indexOf(current);
    const iNew = (CAPITAL_STAGES as readonly number[]).indexOf(target);
    if (iCur === -1 || iNew !== iCur + 1) return { ok: false, reason: "SKIPS_A_STAGE" };
    if (ctx.accountTotalUsdt < target) return { ok: false, reason: "ACCOUNT_TOO_SMALL" };
  }
  return { ok: true, from: current, to: target as CapitalStage };
}
