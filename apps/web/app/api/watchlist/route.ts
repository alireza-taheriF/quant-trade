import { NextResponse } from "next/server";
import { db, tx } from "../../../lib/server/db";
import { err, guard } from "../../../lib/server/session";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const SYMBOL = /^[A-Z0-9]{2,15}$/;
const KINDS = new Set(["PRICE_ABOVE", "PRICE_BELOW", "RSI_ABOVE", "RSI_BELOW", "BB_BREAK", "ICHIMOKU_CROSS", "MACD_CROSS", "SMA_CROSS", "NEWS_SHOCK", "SIGNAL"]);
const TFS = new Set(["15m", "30m", "1h", "4h", "1d"]);
const MAX_LISTS = 10;
const MAX_ITEMS = 100;
const MAX_ALERTS = 200;

/** واچ‌لیست پیش‌فرض را اگر نبود می‌سازد و شناسه‌اش را برمی‌گرداند. */
async function ensureDefault(userId: string): Promise<string> {
  const r = await db().query(
    `INSERT INTO watchlists (user_id, name) VALUES ($1, 'اصلی')
     ON CONFLICT (user_id, name) DO UPDATE SET name = EXCLUDED.name RETURNING id`,
    [userId],
  );
  return r.rows[0].id;
}

async function load(userId: string) {
  await ensureDefault(userId);
  const [lists, items, alerts, events, snaps] = await Promise.all([
    db().query(`SELECT id, name, position FROM watchlists WHERE user_id = $1 ORDER BY position, created_at`, [userId]),
    db().query(
      `SELECT i.watchlist_id, i.symbol, i.note, i.added_at FROM watchlist_items i
         JOIN watchlists w ON w.id = i.watchlist_id WHERE w.user_id = $1 ORDER BY i.added_at`,
      [userId],
    ),
    db().query(
      `SELECT id, symbol, kind, timeframe, params, is_active, cooldown_min, last_fired_at FROM watch_alerts
        WHERE user_id = $1 ORDER BY created_at DESC`,
      [userId],
    ),
    db().query(
      `SELECT id, symbol, message, price, created_at FROM watch_alert_events WHERE user_id = $1
        ORDER BY created_at DESC LIMIT 50`,
      [userId],
    ),
    db().query(
      `SELECT s.symbol, s.timeframe, s.bar_time, s.price, s.states, s.vals, s.news, s.updated_at FROM indicator_snapshots s
        WHERE s.symbol IN (SELECT i.symbol FROM watchlist_items i JOIN watchlists w ON w.id = i.watchlist_id WHERE w.user_id = $1)`,
      [userId],
    ),
  ]);
  return {
    lists: lists.rows.map((l) => ({
      id: l.id,
      name: l.name,
      symbols: items.rows.filter((i) => i.watchlist_id === l.id).map((i) => i.symbol),
    })),
    alerts: alerts.rows.map((a) => ({
      id: a.id,
      symbol: a.symbol,
      kind: a.kind,
      timeframe: a.timeframe,
      params: a.params,
      active: a.is_active,
      cooldownMin: a.cooldown_min,
      lastFiredAt: a.last_fired_at ? new Date(a.last_fired_at).getTime() : null,
    })),
    events: events.rows.map((e) => ({ id: String(e.id), symbol: e.symbol, message: e.message, price: Number(e.price), at: new Date(e.created_at).getTime() })),
    snapshots: snaps.rows.map((s) => ({
      symbol: s.symbol,
      timeframe: s.timeframe,
      barTime: new Date(s.bar_time).getTime(),
      price: Number(s.price),
      states: s.states,
      values: s.vals,
      news: s.news,
      updatedAt: new Date(s.updated_at).getTime(),
    })),
  };
}

export async function GET() {
  const u = await guard();
  if (u instanceof NextResponse) return u;
  return NextResponse.json(await load(u.id));
}

type Body = Record<string, unknown> & { action?: string };

/** همه تغییرات واچ‌لیست و هشدارها؛ مالکیت هر شناسه سمت سرور بررسی می‌شود. */
export async function POST(req: Request) {
  const u = await guard({ mutate: true });
  if (u instanceof NextResponse) return u;
  const b = ((await req.json().catch(() => null)) ?? {}) as Body;
  const sym = String(b.symbol ?? "").toUpperCase();
  const listId = typeof b.listId === "string" ? b.listId : await ensureDefault(u.id);
  const ownsList = async () =>
    (await db().query(`SELECT 1 FROM watchlists WHERE id = $1 AND user_id = $2`, [listId, u.id])).rowCount === 1;

  switch (b.action) {
    case "add": {
      if (!SYMBOL.test(sym)) return err(400, "bad_symbol");
      if (!(await ownsList())) return err(404, "list_not_found");
      const n = await db().query(`SELECT COUNT(*)::int AS n FROM watchlist_items WHERE watchlist_id = $1`, [listId]);
      if (n.rows[0].n >= MAX_ITEMS) return err(400, "list_full");
      await db().query(
        `INSERT INTO watchlist_items (watchlist_id, symbol, note) VALUES ($1, $2, $3) ON CONFLICT DO NOTHING`,
        [listId, sym, String(b.note ?? "").slice(0, 200)],
      );
      break;
    }
    case "remove": {
      if (!(await ownsList())) return err(404, "list_not_found");
      await db().query(`DELETE FROM watchlist_items WHERE watchlist_id = $1 AND symbol = $2`, [listId, sym]);
      break;
    }
    case "setAll": {
      // همگام‌سازی یک‌جا (مثلاً انتقال واچ‌لیست قدیمی localStorage به سرور)
      const syms = Array.isArray(b.symbols) ? [...new Set(b.symbols.map((s) => String(s).toUpperCase()))].filter((s) => SYMBOL.test(s)) : null;
      if (!syms || syms.length > MAX_ITEMS) return err(400, "bad_symbols");
      if (!(await ownsList())) return err(404, "list_not_found");
      await tx(async (c) => {
        await c.query(`DELETE FROM watchlist_items WHERE watchlist_id = $1 AND NOT (symbol = ANY($2))`, [listId, syms]);
        for (const s of syms) await c.query(`INSERT INTO watchlist_items (watchlist_id, symbol) VALUES ($1, $2) ON CONFLICT DO NOTHING`, [listId, s]);
      });
      break;
    }
    case "createList": {
      const name = String(b.name ?? "").trim().slice(0, 60);
      if (!name) return err(400, "bad_name");
      const n = await db().query(`SELECT COUNT(*)::int AS n FROM watchlists WHERE user_id = $1`, [u.id]);
      if (n.rows[0].n >= MAX_LISTS) return err(400, "too_many_lists");
      await db().query(`INSERT INTO watchlists (user_id, name, position) VALUES ($1, $2, $3) ON CONFLICT DO NOTHING`, [u.id, name, n.rows[0].n]);
      break;
    }
    case "deleteList": {
      const r = await db().query(`DELETE FROM watchlists WHERE id = $1 AND user_id = $2 AND name <> 'اصلی'`, [listId, u.id]);
      if (r.rowCount !== 1) return err(400, "cannot_delete");
      break;
    }
    case "addAlert": {
      const kind = String(b.kind ?? "");
      const tf = String(b.timeframe ?? "1h");
      if (!SYMBOL.test(sym) || !KINDS.has(kind) || !TFS.has(tf)) return err(400, "bad_alert");
      const p = (b.params ?? {}) as Record<string, unknown>;
      const params: Record<string, number> = {};
      if (kind === "PRICE_ABOVE" || kind === "PRICE_BELOW") {
        const price = Number(p.price);
        if (!(price > 0)) return err(400, "bad_price");
        params.price = price;
      }
      if (kind === "RSI_ABOVE" || kind === "RSI_BELOW") {
        const v = Number(p.value);
        if (!(v > 0 && v < 100)) return err(400, "bad_value");
        params.value = v;
      }
      if (kind === "SMA_CROSS") {
        params.fast = [20, 50].includes(Number(p.fast)) ? Number(p.fast) : 50;
        params.slow = [50, 200].includes(Number(p.slow)) ? Number(p.slow) : 200;
      }
      const n = await db().query(`SELECT COUNT(*)::int AS n FROM watch_alerts WHERE user_id = $1`, [u.id]);
      if (n.rows[0].n >= MAX_ALERTS) return err(400, "too_many_alerts");
      const cooldown = Math.min(10080, Math.max(5, Number(b.cooldownMin) || 60));
      await db().query(
        `INSERT INTO watch_alerts (user_id, symbol, kind, timeframe, params, cooldown_min) VALUES ($1,$2,$3,$4,$5,$6)`,
        [u.id, sym, kind, tf, JSON.stringify(params), cooldown],
      );
      break;
    }
    case "toggleAlert":
    case "deleteAlert": {
      const id = String(b.id ?? "");
      const q =
        b.action === "deleteAlert"
          ? `DELETE FROM watch_alerts WHERE id = $1 AND user_id = $2`
          : `UPDATE watch_alerts SET is_active = NOT is_active WHERE id = $1 AND user_id = $2`;
      const r = await db().query(q, [id, u.id]);
      if (r.rowCount !== 1) return err(404, "alert_not_found");
      break;
    }
    default:
      return err(400, "unknown_action");
  }
  return NextResponse.json({ ok: true, ...(await load(u.id)) });
}
