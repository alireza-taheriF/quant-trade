import "server-only";
import { cookies, headers } from "next/headers";
import { NextResponse } from "next/server";
import { db, isLive } from "./db";
import { randomToken, sha256 } from "./crypto";

export const SESSION_COOKIE = "qt_session";
const TTL_DAYS = 7;

export interface SessionUser {
  id: string;
  email: string;
  fullName: string | null;
  plan: "FREE" | "PRO";
  role: string;
  totpEnabled: boolean;
  mfaPending: boolean;
}

function clientIp(h: Headers): string | null {
  const ip = h.get("x-forwarded-for")?.split(",")[0]?.trim() || h.get("x-real-ip");
  return ip && /^[0-9a-fA-F.:]+$/.test(ip) ? ip : null;
}

/** نشست جدید. نشست mfaPending فقط ۱۰ دقیقه برای وارد کردن کد TOTP اعتبار دارد. */
export async function createSession(userId: string, mfaPending: boolean): Promise<string> {
  const token = randomToken();
  const h = await headers();
  await db().query(
    `INSERT INTO sessions (token_hash, user_id, mfa_pending, expires_at, user_agent, ip)
     VALUES ($1, $2, $3, NOW() + CASE WHEN $3 THEN INTERVAL '10 minutes' ELSE make_interval(days => $4) END, $5, $6)`,
    [sha256(token), userId, mfaPending, TTL_DAYS, h.get("user-agent")?.slice(0, 300) ?? null, clientIp(h)]
  );
  return token;
}

export function setSessionCookie(res: NextResponse, token: string, mfaPending: boolean) {
  res.cookies.set(SESSION_COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production" && process.env.INSECURE_COOKIES !== "1",
    sameSite: "lax",
    path: "/",
    maxAge: mfaPending ? 600 : TTL_DAYS * 86400,
  });
}

export function clearSessionCookie(res: NextResponse) {
  res.cookies.set(SESSION_COOKIE, "", { httpOnly: true, path: "/", maxAge: 0 });
}

export async function sessionToken(): Promise<string | undefined> {
  return (await cookies()).get(SESSION_COOKIE)?.value;
}

export async function readSession(): Promise<SessionUser | null> {
  const token = await sessionToken();
  if (!token) return null;
  const r = await db().query(
    `UPDATE sessions s SET last_seen_at = NOW()
       FROM users u
      WHERE s.token_hash = $1 AND s.user_id = u.id AND s.expires_at > NOW()
  RETURNING u.id, u.email, u.full_name, u.plan, u.role, u.totp_enabled, s.mfa_pending`,
    [sha256(token)]
  );
  const row = r.rows[0];
  if (!row) return null;
  return {
    id: row.id,
    email: row.email,
    fullName: row.full_name,
    plan: row.plan,
    role: row.role,
    totpEnabled: row.totp_enabled,
    mfaPending: row.mfa_pending,
  };
}

export async function destroySession(): Promise<void> {
  const token = await sessionToken();
  if (token) await db().query(`DELETE FROM sessions WHERE token_hash = $1`, [sha256(token)]);
}

/** مسیرهای تغییر‌دهنده فقط از همان مبدأ پذیرفته می‌شوند (محافظ CSRF در کنار SameSite). */
export async function sameOrigin(): Promise<boolean> {
  const h = await headers();
  const origin = h.get("origin");
  const host = h.get("x-forwarded-host") ?? h.get("host");
  if (!origin) return h.get("sec-fetch-site") === "same-origin";
  try {
    return new URL(origin).host === host;
  } catch {
    return false;
  }
}

export const err = (status: number, error: string, extra: Record<string, unknown> = {}) =>
  NextResponse.json({ error, ...extra }, { status });

/**
 * نگهبان مشترک مسیرهای API. خروجی یا کاربر است یا پاسخ خطا.
 * - بدون DATABASE_URL: 503 (وب در حالت نمایشی است)
 * - درخواست تغییردهنده از مبدأ دیگر: 403
 * - بدون نشست کامل: 401 (نشست mfaPending فقط برای /api/auth/totp/verify کافی است)
 */
export async function guard(opts: { mutate?: boolean; allowMfaPending?: boolean } = {}): Promise<SessionUser | NextResponse> {
  if (!isLive()) return err(503, "demo_mode");
  if (opts.mutate && !(await sameOrigin())) return err(403, "bad_origin");
  const u = await readSession();
  if (!u) return err(401, "unauthenticated");
  if (u.mfaPending && !opts.allowMfaPending) return err(401, "mfa_required");
  return u;
}
