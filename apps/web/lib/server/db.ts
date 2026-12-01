import "server-only";
import { Pool, type PoolClient } from "pg";

/**
 * اتصال Postgres. اگر DATABASE_URL تنظیم نشده باشد، وب در حالت نمایشی کار می‌کند
 * (حساب در localStorage) و مسیرهای /api/auth و /api/account پاسخ 503 می‌دهند.
 */
let pool: Pool | null = null;

export function isLive(): boolean {
  return !!process.env.DATABASE_URL;
}

export function db(): Pool {
  if (!process.env.DATABASE_URL) throw new Error("DATABASE_URL is not set");
  if (!pool) pool = new Pool({ connectionString: process.env.DATABASE_URL, max: 10 });
  return pool;
}

export async function tx<T>(fn: (c: PoolClient) => Promise<T>): Promise<T> {
  const c = await db().connect();
  try {
    await c.query("BEGIN");
    const out = await fn(c);
    await c.query("COMMIT");
    return out;
  } catch (e) {
    await c.query("ROLLBACK");
    throw e;
  } finally {
    c.release();
  }
}
