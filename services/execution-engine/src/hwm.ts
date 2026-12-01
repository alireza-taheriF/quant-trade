export type CopySourceType = "AUTO_BOT" | "MASTER";

export interface HwmState {
  cumulativePnlUsdt: number;
  highWaterMarkUsdt: number;
  fuelBalanceUsdt: number;
  masterEarningsUsdt: number;
}

export interface SettlementResult {
  profitAboveHwm: number;
  totalFeeUsdt: number;
  platformFeeUsdt: number;
  masterFeeUsdt: number;
  updatedState: HwmState;
  lowFuelWarning: boolean;
  shouldPauseNewTrades: boolean;
}

const RATES = {
  AUTO_BOT: { total: 0.15, platform: 0.15, master: 0.0 },
  MASTER: { total: 0.20, platform: 0.06, master: 0.14 },
} as const;

const round4 = (n: number): number => Math.round(n * 10000) / 10000;

export function settleTradeWithHwm(
  state: HwmState,
  tradeNetPnlUsdt: number,
  sourceType: CopySourceType
): SettlementResult {
  const newCumulative = round4(state.cumulativePnlUsdt + tradeNetPnlUsdt);
  let newHwm = state.highWaterMarkUsdt;
  let profitAboveHwm = 0;
  let totalFee = 0;
  let platformFee = 0;
  let masterFee = 0;

  if (newCumulative > state.highWaterMarkUsdt) {
    profitAboveHwm = round4(newCumulative - state.highWaterMarkUsdt);
    const rate = RATES[sourceType];
    totalFee = round4(profitAboveHwm * rate.total);
    platformFee = round4(profitAboveHwm * rate.platform);
    masterFee = round4(profitAboveHwm * rate.master);
    newHwm = newCumulative;
  }

  const newFuelBalance = round4(state.fuelBalanceUsdt - totalFee);
  const newMasterEarnings = round4(state.masterEarningsUsdt + masterFee);

  return {
    profitAboveHwm,
    totalFeeUsdt: totalFee,
    platformFeeUsdt: platformFee,
    masterFeeUsdt: masterFee,
    updatedState: {
      cumulativePnlUsdt: newCumulative,
      highWaterMarkUsdt: newHwm,
      fuelBalanceUsdt: newFuelBalance,
      masterEarningsUsdt: newMasterEarnings,
    },
    lowFuelWarning: newFuelBalance < 5,
    shouldPauseNewTrades: newFuelBalance <= 0,
  };
}
