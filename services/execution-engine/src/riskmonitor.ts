/**
 * پایش ریسک دقیقه‌ای: Kill Switch (افت از اوج) و سقف ضرر روزانه واقعی.
 *
 * Equity:
 * - مبنای BOT (پیش‌فرض): بودجه + PnL تحقق‌یافته تجمعی ربات (بعد از کارمزد) + PnL باز پوزیشن‌های ربات
 *   (با قیمت لحظه‌ای و کسر هزینه تخمینی خروج). مستقل از پول دیگر کاربر در همان حساب.
 * - مبنای ACCOUNT: موجودی کل USDT حساب + PnL باز همه پوزیشن‌ها (برای حساب/ساب‌اکانت اختصاصی).
 *
 * قواعد:
 * - Kill: اگر equity ≤ hwm × (1 − kill_drawdown_pct) → همه پوزیشن‌های ربات بسته، ربات PAUSED_RISK،
 *   هشدار فوری. ادامه فقط دستی؛ هنگام ادامه hwm به Equity همان لحظه ریست می‌شود.
 * - روزانه: اگر equity ≤ day_start × (1 − daily_stop_pct) → ورود جدید تا پایان روز UTC ممنوع.
 *   «ضرر روزانه» = تغییر Equity از اولین پایش روز، پس هم تحقق‌یافته و هم باز را دارد.
 *   پوزیشن‌های باز با SL خودشان مدیریت می‌شوند؛ اگر افت ادامه پیدا کند Kill Switch می‌بندد.
 * - اگر قیمت یکی از پوزیشن‌ها در دسترس نباشد، پایش «نامعتبر» است: ورود جدید ممنوع، ولی Kill با
 *   داده ناقص اجرا نمی‌شود (بستن همه بر اساس قیمت غلط خطرناک‌تر است). پس از ۵ پایش نامعتبر پیاپی
 *   هشدار جدا فرستاده می‌شود.
 */

export interface OpenTrade {
  side: "LONG" | "SHORT";
  qty: number;
  entryPrice: number;
  /** قیمت فعلی؛ null یعنی در دسترس نیست */
  markPrice: number | null;
}

export interface EquityInput {
  budgetUsdt: number;
  realizedNetPnlUsdt: number;
  open: OpenTrade[];
  /** هزینه تخمینی خروج هر طرف (کارمزد + لغزش)، مثلاً 0.0015 */
  exitCostRate: number;
}

export interface EquityResult {
  equity: number;
  unrealized: number;
  complete: boolean;
}

export function unrealizedPnl(open: OpenTrade[], exitCostRate: number): { pnl: number; complete: boolean } {
  let pnl = 0;
  let complete = true;
  for (const t of open) {
    if (t.markPrice === null || !(t.markPrice > 0)) {
      complete = false;
      continue;
    }
    const dir = t.side === "LONG" ? 1 : -1;
    pnl += dir * (t.markPrice - t.entryPrice) * t.qty - t.markPrice * t.qty * exitCostRate;
  }
  return { pnl, complete };
}

export function botEquity(i: EquityInput): EquityResult {
  const u = unrealizedPnl(i.open, i.exitCostRate);
  return { equity: i.budgetUsdt + i.realizedNetPnlUsdt + u.pnl, unrealized: u.pnl, complete: u.complete };
}

export interface RiskState {
  hwm: number;
  dayUtc: string; // YYYY-MM-DD
  dayStartEquity: number;
  dailyBlocked: boolean;
}

export interface RiskLimits {
  killDrawdownPct: number; // 10
  dailyStopPct: number; // 5
}

export type RiskAction = "NONE" | "BLOCK_NEW" | "KILL";

export interface RiskDecision {
  action: RiskAction;
  state: RiskState;
  drawdownPct: number;
  dailyPnlPct: number;
  /** فقط وقتی true است که این پایش برای اولین بار سقف روزانه را رد کرده (برای هشدار یک‌باره) */
  dailyJustTriggered: boolean;
  reason?: string;
}

export const utcDay = (d: Date) => d.toISOString().slice(0, 10);

export function initialState(equity: number, now: Date): RiskState {
  return { hwm: equity, dayUtc: utcDay(now), dayStartEquity: equity, dailyBlocked: false };
}

/** یک پایش. state قبلی + equity فعلی → تصمیم و state جدید. تابع خالص است. */
export function evaluateRisk(prev: RiskState, eq: EquityResult, limits: RiskLimits, now: Date): RiskDecision {
  const today = utcDay(now);
  let state: RiskState = { ...prev };
  if (state.dayUtc !== today) {
    // روز جدید: مبنای روزانه Equity همین لحظه است و قفل روزانه باز می‌شود
    state = { ...state, dayUtc: today, dayStartEquity: eq.equity, dailyBlocked: false };
  }
  if (!eq.complete) {
    // داده ناقص: HWM را بالا نمی‌بریم، Kill نمی‌کنیم، ولی ورود جدید ممنوع
    const ddPct = state.hwm > 0 ? (1 - eq.equity / state.hwm) * 100 : 0;
    return { action: "BLOCK_NEW", state, drawdownPct: ddPct, dailyPnlPct: 0, dailyJustTriggered: false, reason: "INCOMPLETE_PRICES" };
  }
  if (eq.equity > state.hwm) state.hwm = eq.equity;
  const drawdownPct = state.hwm > 0 ? (1 - eq.equity / state.hwm) * 100 : 0;
  const dailyPnlPct = state.dayStartEquity > 0 ? (eq.equity / state.dayStartEquity - 1) * 100 : 0;

  if (drawdownPct >= limits.killDrawdownPct - 1e-9) {
    return { action: "KILL", state, drawdownPct, dailyPnlPct, dailyJustTriggered: false, reason: "DRAWDOWN_FROM_HWM" };
  }
  let dailyJustTriggered = false;
  if (!state.dailyBlocked && dailyPnlPct <= -limits.dailyStopPct + 1e-9) {
    state.dailyBlocked = true;
    dailyJustTriggered = true;
  }
  return {
    action: state.dailyBlocked ? "BLOCK_NEW" : "NONE",
    state,
    drawdownPct,
    dailyPnlPct,
    dailyJustTriggered,
    reason: state.dailyBlocked ? "DAILY_LOSS_LIMIT" : undefined,
  };
}

/** ادامه دستی بعد از Kill: HWM و مبنای روزانه به Equity فعلی ریست می‌شوند. */
export function resumeState(equity: number, now: Date): RiskState {
  return initialState(equity, now);
}
