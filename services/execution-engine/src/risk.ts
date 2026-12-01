import crypto from "crypto";

export interface RiskConfig {
  followerBalanceUsdt: number;
  dailyRealizedLossUsdt: number;
  dailyStopLossPct: number;
  maxLeverage: number;
  maxSlippagePct: number;
}

export function calculateProportionalMargin(
  masterBalanceUsdt: number,
  masterMarginUsedUsdt: number,
  followerBalanceUsdt: number
): number {
  if (masterBalanceUsdt <= 0 || followerBalanceUsdt <= 0) return 0;
  const masterRatio = Math.min(1, masterMarginUsedUsdt / masterBalanceUsdt);
  return Math.round(followerBalanceUsdt * masterRatio * 100) / 100;
}

export function checkRiskGuards(
  config: RiskConfig,
  requestedLeverage: number,
  signalPrice: number,
  currentMarketPrice: number
): { allowed: boolean; reason?: string; effectiveLeverage: number } {
  const maxDailyLoss = (config.followerBalanceUsdt * config.dailyStopLossPct) / 100;
  if (config.dailyRealizedLossUsdt >= maxDailyLoss) {
    return { allowed: false, reason: "DAILY_STOP_LOSS_TRIGGERED", effectiveLeverage: 1 };
  }

  const slippagePct = (Math.abs(currentMarketPrice - signalPrice) / signalPrice) * 100;
  if (slippagePct > config.maxSlippagePct) {
    return { allowed: false, reason: "MAX_SLIPPAGE_EXCEEDED", effectiveLeverage: 1 };
  }

  return {
    allowed: true,
    effectiveLeverage: Math.min(requestedLeverage, config.maxLeverage),
  };
}

export function encryptApiSecret(plainText: string, masterKeyHex: string) {
  const key = Buffer.from(masterKeyHex, "hex");
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", key, iv);
  const encrypted = Buffer.concat([cipher.update(plainText, "utf8"), cipher.final()]);
  const authTag = cipher.getAuthTag();
  return {
    encryptedHex: encrypted.toString("hex"),
    ivHex: iv.toString("hex"),
    authTagHex: authTag.toString("hex"),
  };
}

export function decryptApiSecret(
  encryptedHex: string,
  ivHex: string,
  authTagHex: string,
  masterKeyHex: string
): string {
  const key = Buffer.from(masterKeyHex, "hex");
  const decipher = crypto.createDecipheriv("aes-256-gcm", key, Buffer.from(ivHex, "hex"));
  decipher.setAuthTag(Buffer.from(authTagHex, "hex"));
  const decrypted = Buffer.concat([
    decipher.update(Buffer.from(encryptedHex, "hex")),
    decipher.final(),
  ]);
  return decrypted.toString("utf8");
}
