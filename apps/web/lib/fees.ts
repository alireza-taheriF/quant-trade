/**
 * تسویه کارمزد High-Water Mark — کپی دقیق services/execution-engine/src/hwm.ts
 * برای نمایش شفاف در کیف پول. مرجع پول واقعی تابع SQL settle_trade است.
 */
export type CopySourceType = "AUTO_BOT" | "MASTER";

export interface HwmState {
  cumulativePnlUsdt: number;
  highWaterMarkUsdt: number;
}

export interface SettlementResult {
  profitAboveHwm: number;
  totalFeeUsdt: number;
  platformFeeUsdt: number;
  masterFeeUsdt: number;
  collectedFeeUsdt: number;
  masterReceivableUsdt: number;
  platformReceivableUsdt: number;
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
export const PRO_PRICE_USDT = 29;
export const MIN_DEPOSIT_USDT = 10;

const MICRO = 1_000_000;
const toMicro = (v: number) => {
  if (!Number.isFinite(v)) throw new Error("NON_FINITE_AMOUNT");
  return Math.round(v * MICRO);
};
const fromMicro = (m: number) => m / MICRO;

export function settleTradeWithHwm(input: {
  hwm: HwmState;
  followerFuelBalanceUsdt: number;
  tradeNetPnlUsdt: number;
  sourceType: CopySourceType;
}): SettlementResult {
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
    updatedHwm: { cumulativePnlUsdt: fromMicro(cumulative), highWaterMarkUsdt: fromMicro(newHwm) },
    followerFuelBalanceUsdt: fromMicro(newFuel),
    lowFuelWarning: newFuel < toMicro(LOW_FUEL_THRESHOLD_USDT),
    shouldPauseNewTrades: newFuel <= 0,
  };
}

export interface FeeStep {
  pnl: number;
  cumulative: number;
  hwm: number;
  profitAbove: number;
  fee: number;
  master: number;
  platform: number;
}

/** دنباله سود و زیان معاملات → کارمزد هر مرحله (برای جدول توضیح HWM). */
export function simulateHwm(pnls: number[], source: CopySourceType): FeeStep[] {
  let hwm: HwmState = { cumulativePnlUsdt: 0, highWaterMarkUsdt: 0 };
  return pnls.map((pnl) => {
    const r = settleTradeWithHwm({ hwm, followerFuelBalanceUsdt: 1e9, tradeNetPnlUsdt: pnl, sourceType: source });
    hwm = r.updatedHwm;
    return {
      pnl,
      cumulative: r.updatedHwm.cumulativePnlUsdt,
      hwm: r.updatedHwm.highWaterMarkUsdt,
      profitAbove: r.profitAboveHwm,
      fee: r.totalFeeUsdt,
      master: r.masterFeeUsdt,
      platform: r.platformFeeUsdt,
    };
  });
}

/** برابر calculateProportionalMargin در risk.ts */
export function proportionalMargin(masterBalance: number, masterMargin: number, followerBalance: number, maxPct = 100): number {
  if (masterBalance <= 0 || followerBalance <= 0 || masterMargin <= 0) return 0;
  const ratio = Math.min(Math.min(1, masterMargin / masterBalance), Math.max(0, Math.min(100, maxPct)) / 100);
  return Math.floor(followerBalance * ratio * 100) / 100;
}
