import crypto from "crypto";

export interface RiskConfig {
  followerBalanceUsdt: number;
  dailyRealizedLossUsdt: number;
  dailyStopLossPct: number;
  maxLeverage: number;
  maxSlippagePct: number;
}

export type RiskRejectReason =
  | "INVALID_PRICE"
  | "DAILY_STOP_LOSS_TRIGGERED"
  | "MAX_SLIPPAGE_EXCEEDED";

/**
 * حجم نسبی: همان درصدی از موجودی که Master مصرف کرده، روی موجودی دنبال‌کننده.
 * maxMarginPct سقف اختیاری اشتراک است (ستون allocation_pct) تا یک ورود
 * بزرگ Master کل حساب دنبال‌کننده را درگیر نکند.
 */
export function calculateProportionalMargin(
  masterBalanceUsdt: number,
  masterMarginUsedUsdt: number,
  followerBalanceUsdt: number,
  maxMarginPct = 100
): number {
  if (masterBalanceUsdt <= 0 || followerBalanceUsdt <= 0 || masterMarginUsedUsdt <= 0) return 0;
  const masterRatio = Math.min(1, masterMarginUsedUsdt / masterBalanceUsdt);
  const capRatio = Math.max(0, Math.min(100, maxMarginPct)) / 100;
  const ratio = Math.min(masterRatio, capRatio);
  return Math.floor(followerBalanceUsdt * ratio * 100) / 100;
}

export function checkRiskGuards(
  config: RiskConfig,
  requestedLeverage: number,
  signalPrice: number,
  currentMarketPrice: number
): { allowed: boolean; reason?: RiskRejectReason; effectiveLeverage: number } {
  if (!(signalPrice > 0) || !(currentMarketPrice > 0)) {
    return { allowed: false, reason: "INVALID_PRICE", effectiveLeverage: 1 };
  }

  const maxDailyLoss = (config.followerBalanceUsdt * config.dailyStopLossPct) / 100;
  if (config.dailyRealizedLossUsdt >= maxDailyLoss) {
    return { allowed: false, reason: "DAILY_STOP_LOSS_TRIGGERED", effectiveLeverage: 1 };
  }

  const slippagePct = (Math.abs(currentMarketPrice - signalPrice) / signalPrice) * 100;
  if (slippagePct > config.maxSlippagePct) {
    return { allowed: false, reason: "MAX_SLIPPAGE_EXCEEDED", effectiveLeverage: 1 };
  }

  const lev = Math.floor(Math.min(requestedLeverage, config.maxLeverage));
  return { allowed: true, effectiveLeverage: Math.max(1, lev) };
}

// ───────────────────────── رمزنگاری کلیدهای API ─────────────────────────

export interface EncryptedField {
  encryptedHex: string;
  ivHex: string;
  authTagHex: string;
}

function loadKey(masterKeyHex: string): Buffer {
  const key = Buffer.from(masterKeyHex, "hex");
  if (key.length !== 32) throw new Error("MASTER_KEY_MUST_BE_32_BYTES_HEX");
  return key;
}

/**
 * AES-256-GCM با IV تصادفی ۱۲ بایتی برای هر فیلد.
 * aad (مثلاً `${userId}:${exchange}:apiSecret`) رمزنگار را به صاحب رکورد گره می‌زند:
 * اگر کسی با دسترسی به دیتابیس ستون رمزشده را بین دو کاربر جابه‌جا کند، رمزگشایی شکست می‌خورد.
 */
export function encryptApiSecret(plainText: string, masterKeyHex: string, aad?: string): EncryptedField {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", loadKey(masterKeyHex), iv);
  if (aad) cipher.setAAD(Buffer.from(aad, "utf8"));
  const encrypted = Buffer.concat([cipher.update(plainText, "utf8"), cipher.final()]);
  return {
    encryptedHex: encrypted.toString("hex"),
    ivHex: iv.toString("hex"),
    authTagHex: cipher.getAuthTag().toString("hex"),
  };
}

export function decryptApiSecret(
  encryptedHex: string,
  ivHex: string,
  authTagHex: string,
  masterKeyHex: string,
  aad?: string
): string {
  const decipher = crypto.createDecipheriv("aes-256-gcm", loadKey(masterKeyHex), Buffer.from(ivHex, "hex"));
  if (aad) decipher.setAAD(Buffer.from(aad, "utf8"));
  decipher.setAuthTag(Buffer.from(authTagHex, "hex"));
  return Buffer.concat([decipher.update(Buffer.from(encryptedHex, "hex")), decipher.final()]).toString("utf8");
}

/**
 * apiKey و apiSecret هرکدام IV و authTag مستقل می‌گیرند. استفاده از یک IV برای دو
 * متن با یک کلید در GCM امنیت هر دو را از بین می‌برد (اسکیمای قبلی فقط یک iv داشت).
 */
export function encryptCredentials(
  creds: { apiKey: string; secret: string },
  masterKeyHex: string,
  owner: { userId: string; exchange: string }
): { apiKey: EncryptedField; secret: EncryptedField } {
  const base = `${owner.userId}:${owner.exchange}`;
  return {
    apiKey: encryptApiSecret(creds.apiKey, masterKeyHex, `${base}:apiKey`),
    secret: encryptApiSecret(creds.secret, masterKeyHex, `${base}:apiSecret`),
  };
}

export function decryptCredentials(
  enc: { apiKey: EncryptedField; secret: EncryptedField },
  masterKeyHex: string,
  owner: { userId: string; exchange: string }
): { apiKey: string; secret: string } {
  const base = `${owner.userId}:${owner.exchange}`;
  const d = (f: EncryptedField, tag: string) =>
    decryptApiSecret(f.encryptedHex, f.ivHex, f.authTagHex, masterKeyHex, `${base}:${tag}`);
  return { apiKey: d(enc.apiKey, "apiKey"), secret: d(enc.secret, "apiSecret") };
}
