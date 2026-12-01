import "server-only";
import crypto from "node:crypto";

/* ───────────── رمز عبور: scrypt با نمک تصادفی ───────────── */
const N = 1 << 15;
const R = 8;
const P = 1;
const MAXMEM = 64 * 1024 * 1024;

export function hashPassword(pw: string): string {
  const salt = crypto.randomBytes(16);
  const key = crypto.scryptSync(pw.normalize("NFKC"), salt, 32, { N, r: R, p: P, maxmem: MAXMEM });
  return ["scrypt", N, R, P, salt.toString("base64"), key.toString("base64")].join("$");
}

export function verifyPassword(pw: string, stored: string): boolean {
  const parts = stored.split("$");
  if (parts.length !== 6 || parts[0] !== "scrypt") return false;
  const expected = Buffer.from(parts[5], "base64");
  const got = crypto.scryptSync(pw.normalize("NFKC"), Buffer.from(parts[4], "base64"), expected.length, {
    N: Number(parts[1]),
    r: Number(parts[2]),
    p: Number(parts[3]),
    maxmem: MAXMEM,
  });
  return crypto.timingSafeEqual(expected, got);
}

/** هش ساختگی برای مقایسه وقتی ایمیل وجود ندارد، تا زمان پاسخ وجود حساب را لو ندهد. */
export const DUMMY_HASH = hashPassword(crypto.randomBytes(12).toString("hex"));

/* ───────────── AES-256-GCM — همان قالب execution-engine/src/risk.ts ───────────── */
export interface EncryptedField {
  encryptedHex: string;
  ivHex: string;
  authTagHex: string;
}

function masterKey(): Buffer {
  const key = Buffer.from(process.env.MASTER_KEY_HEX ?? "", "hex");
  if (key.length !== 32) throw new Error("MASTER_KEY_HEX must be 32 bytes hex");
  return key;
}

export function encrypt(plain: string, aad: string): EncryptedField {
  const iv = crypto.randomBytes(12);
  const c = crypto.createCipheriv("aes-256-gcm", masterKey(), iv);
  c.setAAD(Buffer.from(aad, "utf8"));
  const enc = Buffer.concat([c.update(plain, "utf8"), c.final()]);
  return { encryptedHex: enc.toString("hex"), ivHex: iv.toString("hex"), authTagHex: c.getAuthTag().toString("hex") };
}

export function decrypt(f: EncryptedField, aad: string): string {
  const d = crypto.createDecipheriv("aes-256-gcm", masterKey(), Buffer.from(f.ivHex, "hex"));
  d.setAAD(Buffer.from(aad, "utf8"));
  d.setAuthTag(Buffer.from(f.authTagHex, "hex"));
  return Buffer.concat([d.update(Buffer.from(f.encryptedHex, "hex")), d.final()]).toString("utf8");
}

export const sha256 = (s: string) => crypto.createHash("sha256").update(s).digest("hex");
export const randomToken = (bytes = 32) => crypto.randomBytes(bytes).toString("base64url");
