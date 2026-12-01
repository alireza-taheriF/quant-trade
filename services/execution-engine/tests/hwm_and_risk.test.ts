import crypto from "crypto";
import { describe, expect, it } from "vitest";
import { settleTradeWithHwm } from "../src/hwm";
import {
  calculateProportionalMargin,
  checkRiskGuards,
  decryptApiSecret,
  decryptCredentials,
  encryptApiSecret,
  encryptCredentials,
} from "../src/risk";

describe("High-Water Mark & Fuel Wallet Settlement", () => {
  it("charges 0 fee during drawdown recovery and 15% only above previous peak (AUTO_BOT)", () => {
    let hwm = { cumulativePnlUsdt: 0, highWaterMarkUsdt: 0 };
    let fuel = 50;

    const r1 = settleTradeWithHwm({ hwm, followerFuelBalanceUsdt: fuel, tradeNetPnlUsdt: -200, sourceType: "AUTO_BOT" });
    expect(r1.totalFeeUsdt).toBe(0);
    expect(r1.updatedHwm.highWaterMarkUsdt).toBe(0);
    hwm = r1.updatedHwm;

    const r2 = settleTradeWithHwm({ hwm, followerFuelBalanceUsdt: fuel, tradeNetPnlUsdt: 200, sourceType: "AUTO_BOT" });
    expect(r2.totalFeeUsdt).toBe(0);
    expect(r2.updatedHwm.cumulativePnlUsdt).toBe(0);
    hwm = r2.updatedHwm;

    const r3 = settleTradeWithHwm({ hwm, followerFuelBalanceUsdt: fuel, tradeNetPnlUsdt: 100, sourceType: "AUTO_BOT" });
    expect(r3.profitAboveHwm).toBe(100);
    expect(r3.totalFeeUsdt).toBe(15);
    expect(r3.platformFeeUsdt).toBe(15);
    expect(r3.followerFuelBalanceUsdt).toBe(35);
    expect(r3.updatedHwm.highWaterMarkUsdt).toBe(100);
    fuel = r3.followerFuelBalanceUsdt;
    expect(fuel).toBe(35);
  });

  it("splits 20% into 14% master + 6% platform; master paid only what fuel covers", () => {
    const res = settleTradeWithHwm({
      hwm: { cumulativePnlUsdt: 0, highWaterMarkUsdt: 0 },
      followerFuelBalanceUsdt: 10,
      tradeNetPnlUsdt: 100,
      sourceType: "MASTER",
    });
    expect(res.totalFeeUsdt).toBe(20);
    expect(res.masterFeeUsdt).toBe(14);
    expect(res.platformFeeUsdt).toBe(6);
    expect(res.collectedFeeUsdt).toBe(10);
    expect(res.masterCreditNowUsdt).toBe(7);
    expect(res.masterReceivableUsdt).toBe(7);
    expect(res.platformReceivableUsdt).toBe(3);
    expect(res.followerFuelBalanceUsdt).toBe(-10);
    expect(res.shouldPauseNewTrades).toBe(true);
    expect(res.lowFuelWarning).toBe(true);
  });

  it("has no floating-point drift across many small trades", () => {
    let hwm = { cumulativePnlUsdt: 0, highWaterMarkUsdt: 0 };
    let totalFee = 0;
    for (let i = 0; i < 1000; i += 1) {
      const r = settleTradeWithHwm({ hwm, followerFuelBalanceUsdt: 1e6, tradeNetPnlUsdt: 0.1, sourceType: "AUTO_BOT" });
      hwm = r.updatedHwm;
      totalFee += Math.round(r.totalFeeUsdt * 1e6);
    }
    expect(hwm.cumulativePnlUsdt).toBe(100);
    expect(totalFee / 1e6).toBe(15);
  });
});

describe("Risk Guards & AES-256-GCM Encryption", () => {
  it("sizes follower position proportionally to master, capped by allocation", () => {
    expect(calculateProportionalMargin(10000, 500, 2000)).toBe(100);
    expect(calculateProportionalMargin(10000, 5000, 2000, 10)).toBe(200);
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
    expect(highSlip.reason).toBe("MAX_SLIPPAGE_EXCEEDED");

    const dailyStop = checkRiskGuards({ ...baseCfg, dailyRealizedLossUsdt: 50 }, 3, 100, 100.1);
    expect(dailyStop.reason).toBe("DAILY_STOP_LOSS_TRIGGERED");

    expect(checkRiskGuards(baseCfg, 3, 0, 100).reason).toBe("INVALID_PRICE");
  });

  it("encrypts and decrypts exchange API secrets cleanly", () => {
    const masterKey = crypto.randomBytes(32).toString("hex");
    const secret = "coinex_super_secret_key_98765";
    const enc = encryptApiSecret(secret, masterKey);
    expect(enc.encryptedHex).not.toContain(secret);
    expect(decryptApiSecret(enc.encryptedHex, enc.ivHex, enc.authTagHex, masterKey)).toBe(secret);
  });

  it("uses a separate IV per field and binds ciphertext to its owner", () => {
    const masterKey = crypto.randomBytes(32).toString("hex");
    const owner = { userId: "u1", exchange: "COINEX" };
    const enc = encryptCredentials({ apiKey: "k", secret: "s" }, masterKey, owner);
    expect(enc.apiKey.ivHex).not.toBe(enc.secret.ivHex);
    expect(decryptCredentials(enc, masterKey, owner)).toEqual({ apiKey: "k", secret: "s" });
    expect(() => decryptCredentials(enc, masterKey, { userId: "u2", exchange: "COINEX" })).toThrow();
  });

  it("rejects a master key that is not 32 bytes", () => {
    expect(() => encryptApiSecret("x", "abcd")).toThrow("MASTER_KEY_MUST_BE_32_BYTES_HEX");
  });
});
