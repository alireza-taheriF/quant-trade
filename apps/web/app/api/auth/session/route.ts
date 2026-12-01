import { NextResponse } from "next/server";
import { isLive } from "../../../../lib/server/db";
import { clearSessionCookie, destroySession, err, readSession, sameOrigin } from "../../../../lib/server/session";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** وضعیت نشست. در حالت نمایشی { mode: "demo" } برمی‌گرداند تا وب از localStorage استفاده کند. */
export async function GET() {
  if (!isLive()) return NextResponse.json({ mode: "demo" });
  const u = await readSession();
  if (!u) return NextResponse.json({ mode: "live", user: null });
  return NextResponse.json({
    mode: "live",
    user: { email: u.email, fullName: u.fullName, plan: u.plan, totpEnabled: u.totpEnabled },
    mfaPending: u.mfaPending,
  });
}

/** خروج */
export async function DELETE() {
  if (!isLive()) return err(503, "demo_mode");
  if (!(await sameOrigin())) return err(403, "bad_origin");
  await destroySession();
  const res = NextResponse.json({ ok: true });
  clearSessionCookie(res);
  return res;
}
