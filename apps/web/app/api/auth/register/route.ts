import { NextResponse } from "next/server";
import { db, isLive, tx } from "../../../../lib/server/db";
import { hashPassword, randomToken } from "../../../../lib/server/crypto";
import { createSession, err, sameOrigin, setSessionCookie } from "../../../../lib/server/session";

export const runtime = "nodejs";

const EMAIL = /^[^\s@]{1,64}@[^\s@]{1,190}\.[a-z]{2,24}$/i;

export async function POST(req: Request) {
  if (!isLive()) return err(503, "demo_mode");
  if (!(await sameOrigin())) return err(403, "bad_origin");
  const body = (await req.json().catch(() => null)) as { email?: string; password?: string; fullName?: string } | null;
  const email = body?.email?.trim().toLowerCase() ?? "";
  const password = body?.password ?? "";
  const fullName = body?.fullName?.trim().slice(0, 120) || null;
  if (!EMAIL.test(email)) return err(400, "invalid_email");
  if (password.length < 10 || password.length > 200) return err(400, "weak_password");

  const exists = await db().query(`SELECT 1 FROM users WHERE email = $1`, [email]);
  if (exists.rowCount) return err(409, "email_taken");

  const userId = await tx(async (c) => {
    const u = await c.query(`INSERT INTO users (email, password_hash, full_name) VALUES ($1, $2, $3) RETURNING id`, [
      email,
      hashPassword(password),
      fullName,
    ]);
    const id = u.rows[0].id as string;
    await c.query(`INSERT INTO fuel_wallets (user_id) VALUES ($1)`, [id]);
    await c.query(`INSERT INTO telegram_links (user_id, link_token) VALUES ($1, $2)`, [id, randomToken(18)]);
    await c.query(`INSERT INTO activity_log (user_id, tone, title, body) VALUES ($1, 'brand', 'حساب ساخته شد', 'برای امنیت بیشتر ورود دومرحله‌ای را از تنظیمات فعال کنید.')`, [id]);
    return id;
  });

  const token = await createSession(userId, false);
  const res = NextResponse.json({ ok: true }, { status: 201 });
  setSessionCookie(res, token, false);
  return res;
}
