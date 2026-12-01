import { NextResponse } from "next/server";
import { db, tx } from "../../../lib/server/db";
import { encrypt, randomToken } from "../../../lib/server/crypto";
import { err, guard, type SessionUser } from "../../../lib/server/session";
import { loadAccount } from "../../../lib/server/account";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const u = await guard();
  if (u instanceof NextResponse) return u;
  return NextResponse.json(await loadAccount(u.id));
}

const EXCHANGES = new Set(["COINEX", "BINGX", "TOOBIT", "LBANK"]);
const clampNum = (v: unknown, lo: number, hi: number, dflt: number) => {
  const n = Number(v);
  return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : dflt;
};

type Body = Record<string, unknown> & { action?: string };

/**
 * همه تغییرات حساب. هر عملیات سمت سرور اعتبارسنجی می‌شود؛ مقادیری مثل موجودی Fuel،
 * سود و سقف تاریخی فقط با رویداد واقعی (واریز تأییدشده، تسویه معامله) تغییر می‌کنند
 * و از وب قابل تنظیم نیستند.
 */
export async function POST(req: Request) {
  const u = await guard({ mutate: true });
  if (u instanceof NextResponse) return u;
  const b = ((await req.json().catch(() => null)) ?? {}) as Body;
  const handler = HANDLERS[b.action ?? ""];
  if (!handler) return err(400, "unknown_action");
  const out = await handler(u, b);
  if (out instanceof NextResponse) return out;
  return NextResponse.json({ ok: true, ...out, account: await loadAccount(u.id) });
}

const log = (userId: string, tone: string, title: string, body: string) =>
  db().query(`INSERT INTO activity_log (user_id, tone, title, body) VALUES ($1, $2, $3, $4)`, [userId, tone, title, body]);

const HANDLERS: Record<string, (u: SessionUser, b: Body) => Promise<Record<string, unknown> | NextResponse>> = {
  /** کلید رمز می‌شود و غیرفعال ذخیره می‌شود؛ worker تأیید کلید (execution-engine) نبود مجوز برداشت
   *  را با probe اختصاصی صرافی بررسی و فقط بعد از آن فعالش می‌کند. */
  async addExchange(u, b) {
    const exchange = String(b.exchange ?? "");
    const apiKey = String(b.apiKey ?? "").trim();
    const secret = String(b.secret ?? "").trim();
    if (!EXCHANGES.has(exchange)) return err(400, "bad_exchange");
    if (apiKey.length < 16 || secret.length < 16 || apiKey.length > 200 || secret.length > 200) return err(400, "bad_key");
    const base = `${u.id}:${exchange}`;
    const k = encrypt(apiKey, `${base}:apiKey`);
    const s = encrypt(secret, `${base}:apiSecret`);
    const mask = `${apiKey.slice(0, 4)}••••••••${apiKey.slice(-4)}`;
    const r = await db().query(
      `INSERT INTO exchange_api_keys (user_id, exchange, api_key_encrypted, api_key_iv_hex, api_key_auth_tag_hex,
              api_secret_encrypted, api_secret_iv_hex, api_secret_auth_tag_hex, is_sub_account, ip_whitelisted,
              label, key_mask, is_active, withdraw_disabled_verified)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,FALSE,FALSE)
       ON CONFLICT (user_id, exchange) DO NOTHING RETURNING id`,
      [u.id, exchange, k.encryptedHex, k.ivHex, k.authTagHex, s.encryptedHex, s.ivHex, s.authTagHex, !!b.isSubAccount, !!b.ipWhitelisted, String(b.label ?? "").slice(0, 60), mask]
    );
    if (!r.rowCount) return err(409, "exchange_exists");
    await log(u.id, "brand", `${exchange} اضافه شد`, "کلید در صف بررسی امنیتی است؛ بعد از تأیید نبود مجوز برداشت فعال می‌شود.");
    return { id: r.rows[0].id, pendingVerification: true };
  },

  async removeExchange(u, b) {
    await tx(async (c) => {
      await c.query(`UPDATE copy_subscriptions SET status = 'STOPPED' WHERE follower_id = $1 AND exchange_key_id = $2`, [u.id, b.id]);
      await c.query(`DELETE FROM exchange_api_keys WHERE user_id = $1 AND id = $2`, [u.id, b.id]);
    });
    return {};
  },

  async createSub(u, b) {
    const source = b.source === "MASTER" ? "MASTER" : "AUTO_BOT";
    const ex = await db().query(
      `SELECT id, is_active, withdraw_disabled_verified, is_sub_account FROM exchange_api_keys WHERE user_id = $1 AND id = $2`,
      [u.id, b.exchangeId]
    );
    const e = ex.rows[0];
    if (!e) return err(404, "exchange_not_found");
    if (!e.is_active || !e.withdraw_disabled_verified) return err(409, "exchange_not_verified");
    if (!e.is_sub_account) return err(409, "sub_account_required");
    const fuel = await db().query(`SELECT balance_usdt FROM fuel_wallets WHERE user_id = $1`, [u.id]);
    if (Number(fuel.rows[0]?.balance_usdt ?? 0) < 10) return err(409, "low_fuel");
    const market = b.market === "SPOT" ? "SPOT" : "FUTURES";
    const id = await tx(async (c) => {
      const r = await c.query(
        `INSERT INTO copy_subscriptions (follower_id, source_type, master_id, strategy_id, exchange_key_id, market_type,
                allocation_pct, max_leverage, daily_stop_loss_pct, max_slippage_pct, min_confidence, name, bot_kind)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13) RETURNING id`,
        [
          u.id,
          source,
          source === "MASTER" ? b.masterId ?? null : null,
          source === "AUTO_BOT" ? b.strategyId ?? null : null,
          e.id,
          market,
          clampNum(b.allocationPct, 5, 100, 25),
          market === "SPOT" ? 1 : Math.round(clampNum(b.maxLeverage, 1, 20, 5)),
          clampNum(b.dailyStopPct, 1, 20, 5),
          clampNum(b.maxSlippagePct, 0.1, 2, 0.5),
          source === "AUTO_BOT" ? clampNum(b.minConfidence, 0, 95, 55) : 0,
          String(b.name ?? "").slice(0, 120),
          source === "AUTO_BOT" && b.botKind === "TREND" ? "TREND" : "SIGNALS",
        ]
      );
      await c.query(`INSERT INTO hwm_trackers (subscription_id) VALUES ($1)`, [r.rows[0].id]);
      return r.rows[0].id as string;
    });
    await log(u.id, "brand", `ربات فعال شد: ${String(b.name ?? "")}`, `${market === "SPOT" ? "اسپات" : "فیوچرز"} • تخصیص ${clampNum(b.allocationPct, 5, 100, 25)}٪`);
    return { id };
  },

  /** کاربر فقط می‌تواند ربات را متوقف، ادامه یا تمام کند؛ PAUSED_LOW_FUEL را فقط سیستم تنظیم می‌کند. */
  async updateSub(u, b) {
    const cur = await db().query(`SELECT status, market_type FROM copy_subscriptions WHERE follower_id = $1 AND id = $2`, [u.id, b.id]);
    const s = cur.rows[0];
    if (!s) return err(404, "not_found");
    if (s.status === "STOPPED") return err(409, "stopped");
    const status = b.status as string | undefined;
    if (status && !["ACTIVE", "PAUSED_RISK", "STOPPED"].includes(status)) return err(400, "bad_status");
    if (status === "ACTIVE") {
      const fuel = await db().query(`SELECT balance_usdt FROM fuel_wallets WHERE user_id = $1`, [u.id]);
      if (Number(fuel.rows[0]?.balance_usdt ?? 0) <= 0) return err(409, "low_fuel");
    }
    await db().query(
      `UPDATE copy_subscriptions SET
          status = COALESCE($3, status),
          allocation_pct = COALESCE($4, allocation_pct),
          daily_stop_loss_pct = COALESCE($5, daily_stop_loss_pct),
          max_slippage_pct = COALESCE($6, max_slippage_pct),
          max_leverage = CASE WHEN market_type = 'SPOT' THEN 1 ELSE COALESCE($7, max_leverage) END
        WHERE follower_id = $1 AND id = $2`,
      [
        u.id,
        b.id,
        status ?? null,
        b.allocationPct === undefined ? null : clampNum(b.allocationPct, 5, 100, 25),
        b.dailyStopPct === undefined ? null : clampNum(b.dailyStopPct, 1, 20, 5),
        b.maxSlippagePct === undefined ? null : clampNum(b.maxSlippagePct, 0.1, 2, 0.5),
        b.maxLeverage === undefined ? null : Math.round(clampNum(b.maxLeverage, 1, 20, 5)),
      ]
    );
    return {};
  },

  async saveStrategy(u, b) {
    const w = (b.weights ?? {}) as Record<string, number>;
    const keys = ["fundamental", "technical", "derivatives", "news", "sentiment"];
    const total = keys.reduce((s, k) => s + Math.max(0, Number(w[k]) || 0), 0);
    if (total <= 0) return err(400, "bad_weights");
    const nw = keys.map((k) => Math.round((Math.max(0, Number(w[k]) || 0) / total) * 1000) / 1000);
    const r = await db().query(
      `INSERT INTO strategies (user_id, name, horizon, w_fundamental, w_technical, w_derivatives, w_news, w_sentiment,
              entry_threshold, exit_threshold, allow_short, backtest_summary)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12) RETURNING id`,
      [
        u.id,
        String(b.name ?? "استراتژی").slice(0, 120),
        b.horizon === "LONG_TERM" ? "LONG_TERM" : "SHORT_TERM",
        ...nw,
        clampNum(b.entry, 50, 90, 60),
        clampNum(b.exit, 10, 60, 45),
        !!b.allowShort,
        JSON.stringify({ returnPct: Number(b.returnPct) || 0, winRate: Number(b.winRate) || 0, maxDd: Number(b.maxDd) || 0 }),
      ]
    );
    return { id: r.rows[0].id };
  },

  async deleteStrategy(u, b) {
    const used = await db().query(`SELECT 1 FROM copy_subscriptions WHERE strategy_id = $1 AND status <> 'STOPPED'`, [b.id]);
    if (used.rowCount) return err(409, "strategy_in_use");
    await db().query(`DELETE FROM strategies WHERE user_id = $1 AND id = $2`, [u.id, b.id]);
    return {};
  },

  async telegramPrefs(u, b) {
    const p = (b.prefs ?? {}) as Record<string, unknown>;
    await db().query(
      `UPDATE telegram_links SET min_confidence_alert = $2, prefs = $3 WHERE user_id = $1`,
      [u.id, clampNum(p.minConfidence, 50, 95, 70), JSON.stringify({ signals: !!p.signals, trades: !!p.trades, risk: !!p.risk, daily: !!p.daily })]
    );
    return {};
  },

  async telegramUnlink(u) {
    await db().query(
      `UPDATE telegram_links SET is_active = FALSE, telegram_chat_id = NULL, linked_at = NULL,
              link_token = $2 WHERE user_id = $1`,
      [u.id, randomToken(18)]
    );
    return {};
  },

  async settings(u, b) {
    await db().query(
      `UPDATE users SET full_name = COALESCE($2, full_name), default_horizon = COALESCE($3, default_horizon) WHERE id = $1`,
      [u.id, typeof b.fullName === "string" ? b.fullName.trim().slice(0, 120) || null : null, b.defaultHorizon === "LONG_TERM" || b.defaultHorizon === "SHORT_TERM" ? b.defaultHorizon : null]
    );
    return {};
  },

  /** توقف اضطراری: درخواست در صف panic_requests ثبت می‌شود و execution-engine آن را با بالاترین اولویت اجرا
   *  و نتیجه واقعی هر نماد را در result ثبت می‌کند. ربات‌ها همین‌جا متوقف می‌شوند تا ورود تازه‌ای انجام نشود. */
  async closePosition(u, b) {
    const t = await db().query(`SELECT symbol FROM trades_ledger WHERE user_id = $1 AND id = $2 AND status = 'OPEN'`, [u.id, b.id]);
    if (!t.rowCount) return err(404, "not_found");
    const r = await db().query(
      `INSERT INTO panic_requests (user_id, pause_bots, source, symbol, trade_id) VALUES ($1, FALSE, 'WEB', $2, $3) RETURNING id`,
      [u.id, t.rows[0].symbol, b.id]
    );
    await db().query(`SELECT pg_notify('panic_requests', $1)`, [r.rows[0].id]);
    return { requestId: r.rows[0].id };
  },

  /** اشتراک ماهانه Pro از موجودی Fuel؛ قفل ردیفی تا دو کلیک هم‌زمان دو بار کم نکند. */
  async buyPro(u) {
    const price = Number(process.env.PRO_PRICE_USDT ?? 29);
    const done = await tx(async (c) => {
      const w = await c.query(`SELECT balance_usdt FROM fuel_wallets WHERE user_id = $1 FOR UPDATE`, [u.id]);
      if (Number(w.rows[0]?.balance_usdt ?? 0) < price) return false;
      await c.query(`UPDATE fuel_wallets SET balance_usdt = balance_usdt - $2, updated_at = NOW() WHERE user_id = $1`, [u.id, price]);
      await c.query(`INSERT INTO fuel_charges (user_id, kind, amount_usdt) VALUES ($1, 'PRO', $2)`, [u.id, price]);
      await c.query(
        `UPDATE users SET plan = 'PRO', pro_until = GREATEST(COALESCE(pro_until, NOW()), NOW()) + INTERVAL '30 days' WHERE id = $1`,
        [u.id]
      );
      return true;
    });
    if (!done) return err(409, "low_fuel");
    return {};
  },

  async panic(u, b) {
    const pause = b.pauseBots !== false;
    const id = await tx(async (c) => {
      const r = await c.query(`INSERT INTO panic_requests (user_id, pause_bots, source) VALUES ($1, $2, 'WEB') RETURNING id`, [u.id, pause]);
      if (pause) await c.query(`UPDATE copy_subscriptions SET status = 'PAUSED_RISK' WHERE follower_id = $1 AND status = 'ACTIVE'`, [u.id]);
      await c.query(`SELECT pg_notify('panic_requests', $1)`, [r.rows[0].id]);
      return r.rows[0].id as string;
    });
    await log(u.id, "short", "توقف اضطراری ثبت شد", "پوزیشن‌ها با سفارش بازار و reduceOnly بسته می‌شوند؛ نتیجه هر نماد اینجا گزارش می‌شود.");
    return { panicId: id };
  },
};
