import { NextResponse } from "next/server";
import QRCode from "qrcode";
import { db, tx } from "../../../../lib/server/db";
import { decrypt, encrypt, sha256 } from "../../../../lib/server/crypto";
import { newSecret, otpauthUri, verifyTotp } from "../../../../lib/server/totp";
import { createSession, err, guard, sessionToken, setSessionCookie } from "../../../../lib/server/session";

export const runtime = "nodejs";

const aad = (userId: string) => `${userId}:totp`;

async function loadSecret(userId: string): Promise<{ secret: string | null; lastStep: number; enabled: boolean; fails: number; locked: boolean }> {
  const r = await db().query(
    `SELECT totp_secret_encrypted, totp_iv_hex, totp_auth_tag_hex, totp_last_step, totp_enabled, totp_failures, locked_until FROM users WHERE id = $1`,
    [userId]
  );
  const row = r.rows[0];
  const secret = row?.totp_secret_encrypted
    ? decrypt({ encryptedHex: row.totp_secret_encrypted, ivHex: row.totp_iv_hex, authTagHex: row.totp_auth_tag_hex }, aad(userId))
    : null;
  return { secret, lastStep: Number(row?.totp_last_step ?? 0), enabled: !!row?.totp_enabled, fails: Number(row?.totp_failures ?? 0), locked: !!row?.locked_until && new Date(row.locked_until) > new Date() };
}

/**
 * POST /api/auth/totp  { action }
 * - setup:   کلید جدید (هنوز غیرفعال) و QR برای اپ احراز هویت
 * - enable:  { code } فعال‌سازی با اولین کد درست؛ نشست‌های دیگر باطل می‌شوند
 * - verify:  { code } مرحله دوم ورود؛ نشست نیمه‌کاره به نشست کامل تبدیل می‌شود
 * - disable: { code } خاموش کردن (کد معتبر لازم است)
 */
export async function POST(req: Request) {
  const body = (await req.json().catch(() => null)) as { action?: string; code?: string } | null;
  const action = body?.action;
  const code = (body?.code ?? "").replace(/\s/g, "");
  const u = await guard({ mutate: true, allowMfaPending: action === "verify" });
  if (u instanceof NextResponse) return u;

  if (action === "setup") {
    if (u.totpEnabled) return err(409, "already_enabled");
    const secret = newSecret();
    const enc = encrypt(secret, aad(u.id));
    await db().query(
      `UPDATE users SET totp_secret_encrypted = $2, totp_iv_hex = $3, totp_auth_tag_hex = $4, totp_last_step = 0 WHERE id = $1`,
      [u.id, enc.encryptedHex, enc.ivHex, enc.authTagHex]
    );
    const uri = otpauthUri(secret, u.email);
    const qrSvg = await QRCode.toString(uri, { type: "svg", margin: 1, width: 200 });
    return NextResponse.json({ secret, uri, qrSvg });
  }

  const st = await loadSecret(u.id);
  if (!st.secret) return err(400, "no_secret");
  if (st.locked) return err(429, "locked");
  const step = verifyTotp(st.secret, code, st.lastStep);
  if (step === null) {
    // ۵ کد اشتباه → قفل ۱۵ دقیقه‌ای حساب و ابطال نشست نیمه‌کاره
    const r = await db().query(
      `UPDATE users SET totp_failures = CASE WHEN totp_failures + 1 >= 5 THEN 0 ELSE totp_failures + 1 END,
              locked_until = CASE WHEN totp_failures + 1 >= 5 THEN NOW() + INTERVAL '15 minutes' ELSE locked_until END
        WHERE id = $1 RETURNING locked_until`,
      [u.id]
    );
    const locked = r.rows[0]?.locked_until && new Date(r.rows[0].locked_until) > new Date();
    if (locked && u.mfaPending) await db().query(`DELETE FROM sessions WHERE token_hash = $1`, [sha256((await sessionToken()) ?? "")]);
    return err(locked ? 429 : 401, locked ? "locked" : "bad_code");
  }
  await db().query(`UPDATE users SET totp_last_step = $2, totp_failures = 0 WHERE id = $1`, [u.id, step]);

  if (action === "enable") {
    const current = await sessionToken();
    await tx(async (c) => {
      await c.query(`UPDATE users SET totp_enabled = TRUE WHERE id = $1`, [u.id]);
      await c.query(`DELETE FROM sessions WHERE user_id = $1 AND token_hash <> $2`, [u.id, sha256(current ?? "")]);
      await c.query(`INSERT INTO activity_log (user_id, tone, title, body) VALUES ($1, 'long', 'ورود دومرحله‌ای فعال شد', 'نشست‌های دیگر خارج شدند.')`, [u.id]);
    });
    return NextResponse.json({ ok: true });
  }

  if (action === "verify") {
    if (!u.mfaPending) return NextResponse.json({ ok: true });
    const old = await sessionToken();
    await db().query(`DELETE FROM sessions WHERE token_hash = $1`, [sha256(old ?? "")]);
    const token = await createSession(u.id, false);
    const res = NextResponse.json({ ok: true });
    setSessionCookie(res, token, false);
    return res;
  }

  if (action === "disable") {
    await db().query(
      `UPDATE users SET totp_enabled = FALSE, totp_secret_encrypted = NULL, totp_iv_hex = NULL, totp_auth_tag_hex = NULL WHERE id = $1`,
      [u.id]
    );
    return NextResponse.json({ ok: true });
  }

  return err(400, "unknown_action");
}
