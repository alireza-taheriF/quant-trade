/**
 * تسویه کارمزد با قانون سقف تاریخی سود (High-Water Mark).
 *
 * نکات طراحی:
 * - همه مبالغ داخل تابع به «میکرو-USDT» صحیح (۱e-6) تبدیل می‌شوند تا خطای ممیز
 *   شناور در جمع‌های پشت‌سرهم انباشته نشود. خروجی دوباره USDT با ۶ رقم اعشار است.
 * - HWM روی «سود و زیان تجمعی همین اشتراک» است، نه روی موجودی حساب. پس واریز و
 *   برداشت کاربر در صرافی هیچ اثری روی کارمزد ندارد (فقط PnL معاملات وارد می‌شود).
 * - سهم تریدر مرجع به کیف پول خود تریدر می‌رود، نه به رکورد دنبال‌کننده.
 * - اگر Fuel کافی نباشد، کل کارمزد ثبت می‌شود و Fuel منفی (بدهی) می‌شود. سهم
 *   تریدر و پلتفرم به نسبت مبلغ واقعاً وصول‌شده پرداخت و باقی به‌صورت «طلب معوق»
 *   ثبت می‌شود تا با شارژ بعدی کاربر تسویه شود (تابع settle_receivables در SQL).
 */
export type CopySourceType = "AUTO_BOT" | "MASTER";

export interface HwmState {
  cumulativePnlUsdt: number;
  highWaterMarkUsdt: number;
}

export interface SettlementInput {
  hwm: HwmState;
  followerFuelBalanceUsdt: number;
  tradeNetPnlUsdt: number;
  sourceType: CopySourceType;
}

export interface SettlementResult {
  profitAboveHwm: number;
  totalFeeUsdt: number;
  platformFeeUsdt: number;
  masterFeeUsdt: number;
  /** مبلغی از کارمزد که همین الان از Fuel وصول شد */
  collectedFeeUsdt: number;
  /** سهم معوق تریدر مرجع که بعد از شارژ Fuel پرداخت می‌شود */
  masterReceivableUsdt: number;
  /** سهم معوق پلتفرم */
  platformReceivableUsdt: number;
  /** سهم وصول‌شده تریدر مرجع که همین الان به کیف پول او اضافه می‌شود */
  masterCreditNowUsdt: number;
  updatedHwm: HwmState;
  followerFuelBalanceUsdt: number;
  lowFuelWarning: boolean;
  shouldPauseNewTrades: boolean;
}

export const FEE_RATES = {
  AUTO_BOT: { total: 0.15, platform: 0.15, master: 0.0 },
  MASTER: { total: 0.2, platform: 0.06, master: 0.14 },
} as const;

export const LOW_FUEL_THRESHOLD_USDT = 5;

const MICRO = 1_000_000;
const toMicro = (usdt: number): number => {
  if (!Number.isFinite(usdt)) throw new Error("NON_FINITE_AMOUNT");
  return Math.round(usdt * MICRO);
};
const fromMicro = (micro: number): number => micro / MICRO;

export function settleTradeWithHwm(input: SettlementInput): SettlementResult {
  const rate = FEE_RATES[input.sourceType];
  const cumulative = toMicro(input.hwm.cumulativePnlUsdt) + toMicro(input.tradeNetPnlUsdt);
  const prevHwm = toMicro(input.hwm.highWaterMarkUsdt);
  const fuel = toMicro(input.followerFuelBalanceUsdt);

  let newHwm = prevHwm;
  let profitAbove = 0;
  let totalFee = 0;
  let masterFee = 0;
  let platformFee = 0;

  if (cumulative > prevHwm) {
    profitAbove = cumulative - prevHwm;
    totalFee = Math.round(profitAbove * rate.total);
    // سهم تریدر از کل کارمزد برداشته می‌شود و باقی‌مانده به پلتفرم می‌رسد تا
    // جمع دو سهم دقیقاً برابر کل کارمزد بماند (بدون خطای گرد کردن).
    masterFee = Math.round(profitAbove * rate.master);
    platformFee = totalFee - masterFee;
    newHwm = cumulative;
  }

  const collected = Math.min(totalFee, Math.max(0, fuel));
  const masterCreditNow = totalFee > 0 ? Math.floor((masterFee * collected) / totalFee) : 0;
  const platformCollected = collected - masterCreditNow;
  const newFuel = fuel - totalFee;

  return {
    profitAboveHwm: fromMicro(profitAbove),
    totalFeeUsdt: fromMicro(totalFee),
    platformFeeUsdt: fromMicro(platformFee),
    masterFeeUsdt: fromMicro(masterFee),
    collectedFeeUsdt: fromMicro(collected),
    masterCreditNowUsdt: fromMicro(masterCreditNow),
    masterReceivableUsdt: fromMicro(masterFee - masterCreditNow),
    platformReceivableUsdt: fromMicro(platformFee - platformCollected),
    updatedHwm: {
      cumulativePnlUsdt: fromMicro(cumulative),
      highWaterMarkUsdt: fromMicro(newHwm),
    },
    followerFuelBalanceUsdt: fromMicro(newFuel),
    lowFuelWarning: newFuel < toMicro(LOW_FUEL_THRESHOLD_USDT),
    shouldPauseNewTrades: newFuel <= 0,
  };
}
