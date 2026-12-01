import crypto from "crypto";
import { describe, expect, it } from "vitest";
import { settleTradeWithHwm } from "../src/hwm";
import {
  calculateProportionalMargin,
  checkRiskGuards,
  decryptApiSecret,
  encryptApiSecret,
} from "../src/risk";

describe("High-Water Mark & Fuel Wallet Settlement", () => {
  it("charges 0 fee during drawdown recovery and 15% only above previous peak (AUTO_BOT)", () => {
    let state = {
      cumulativePnlUsdt: 0,
      highWaterMarkUsdt: 0,
      fuelBalanceUsdt: 50,
      masterEarningsUsdt: 0,
    };

    // معامله ۱: ضرر ۲۰۰ دلاری -> کارمزد ۰
    const r1 = settleTradeWithHwm(state, -200, "AUTO_BOT");
    expect(r1.totalFeeUsdt).toBe(0);
    expect(r1.updatedState.highWaterMarkUsdt).toBe(0);
    state = r1.updatedState;

    // معامله ۲: سود ۲۰۰ دلاری (جبران ضرر) -> کارمزد ۰
    const r2 = settleTradeWithHwm(state, 200, "AUTO_BOT");
    expect(r2.totalFeeUsdt).toBe(0);
    expect(r2.updatedState.cumulativePnlUsdt).toBe(0);
    state = r2.updatedState;

    // معامله ۳: سود ۱۰۰ دلاری جدید -> ۱۵ دلار کارمزد
    const r3 = settleTradeWithHwm(state, 100, "AUTO_BOT");
    expect(r3.profitAboveHwm).toBe(100);
    expect(r3.totalFeeUsdt).toBe(15);
    expect(r3.platformFeeUsdt).toBe(15);
    expect(r3.updatedState.fuelBalanceUsdt).toBe(35);
    expect(r3.updatedState.highWaterMarkUsdt).toBe(100);
  });

  it("splits 20% fee into 14% master + 6% platform and pauses on depleted fuel", () => {
    const state = {
      cumulativePnlUsdt: 0,
      highWaterMarkUsdt: 0,
      fuelBalanceUsdt: 18,
      masterEarningsUsdt: 0,
    };

    const res = settleTradeWithHwm(state, 100, "MASTER");
    expect(res.totalFeeUsdt).toBe(20);
    expect(res.masterFeeUsdt).toBe(14);
    expect(res.platformFeeUsdt).toBe(6);
    expect(res.updatedState.masterEarningsUsdt).toBe(14);
    expect(res.shouldPauseNewTrades).toBe(true);
    expect(res.lowFuelWarning).toBe(true);
  });
});

describe("Risk Guards & AES-256-GCM Encryption", () => {
  it("sizes follower position proportionally to master", () => {
    // تریدر مرجع با ۱۰۰۰۰ دلار، ۵۰۰ دلار (۵٪) وارد می‌شود -> دنبال‌کننده با ۲۰۰۰ دلار باید ۱۰۰ دلار وارد شود
    expect(calculateProportionalMargin(10000, 500, 2000)).toBe(100);
  });

  it("blocks trade on daily stop loss or high slippage and caps leverage", () => {
    const baseCfg = {
      followerBalanceUsdt: 1000,
      dailyRealizedLossUsdt: 0,
      dailyStopLossPct: 5,
      maxLeverage: 5,
      maxSlippagePct: 0.5,
    };

    const ok = checkRiskGuards(baseCfg, 10, 100, 100.3);
    expect(ok.allowed).toBe(true);
    expect(ok.effectiveLeverage).toBe(5);

    const highSlip = checkRiskGuards(baseCfg, 3, 100, 101.2);
    expect(highSlip.allowed).toBe(false);
    expect(highSlip.reason).toBe("MAX_SLIPPAGE_EXCEEDED");

    const dailyStop = checkRiskGuards({ ...baseCfg, dailyRealizedLossUsdt: 50 }, 3, 100, 100.1);
    expect(dailyStop.allowed).toBe(false);
    expect(dailyStop.reason).toBe("DAILY_STOP_LOSS_TRIGGERED");
  });

  it("encrypts and decrypts exchange API secrets cleanly", () => {
    const masterKey = crypto.randomBytes(32).toString("hex");
    const secret = "coinex_super_secret_key_98765";
    const enc = encryptApiSecret(secret, masterKey);
    expect(enc.encryptedHex).not.toContain(secret);
    expect(decryptApiSecret(enc.encryptedHex, enc.ivHex, enc.authTagHex, masterKey)).toBe(secret);
  });
});
