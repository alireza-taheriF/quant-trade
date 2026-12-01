import { NextResponse } from "next/server";
import { db, isLive } from "../../../../lib/server/db";
import { DUMMY_HASH, verifyPassword } from "../../../../lib/server/crypto";
import { createSession, err, sameOrigin, setSessionCookie } from "../../../../lib/server/session";

export const runtime = "nodejs";

const MAX_FAILS = 5;

export async function POST(req: Request) {
  if (!isLive()) return err(503, "demo_mode");
  if (!(await sameOrigin())) return err(403, "bad_origin");
  const body = (await req.json().catch(() => null)) as { email?: string; password?: string } | null;
  const email = body?.email?.trim().toLowerCase() ?? "";
  const password = body?.password ?? "";

  const r = await db().query(
    `SELECT id, password_hash, totp_enabled, failed_logins, locked_until FROM users WHERE email = $1`,
    [email]
  );
  const u = r.rows[0];
  if (u?.locked_until && new Date(u.locked_until) > new Date()) {
    return err(429, "locked", { until: u.locked_until });
  }
  // حتی وقتی ایمیل وجود ندارد هش مقایسه می‌شود تا زمان پاسخ وجود حساب را لو ندهد.
  const ok = verifyPassword(password, u?.password_hash ?? DUMMY_HASH) && !!u;
  if (!ok) {
    if (u) {
      await db().query(
        `UPDATE users SET failed_logins = failed_logins + 1,
                locked_until = CASE WHEN failed_logins + 1 >= $2 THEN NOW() + INTERVAL '15 minutes' ELSE locked_until END
          WHERE id = $1`,
        [u.id, MAX_FAILS]
      );
    }
    return err(401, "bad_credentials");
  }
  await db().query(`UPDATE users SET failed_logins = 0, locked_until = NULL WHERE id = $1`, [u.id]);

  const mfa = !!u.totp_enabled;
  const token = await createSession(u.id, mfa);
  const res = NextResponse.json({ ok: true, mfa });
  setSessionCookie(res, token, mfa);
  return res;
}
