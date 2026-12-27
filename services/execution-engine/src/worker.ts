/**
 * Worker صف‌های وب:
 * ۱) تأیید کلیدهای تازه: کلید رمزگشایی و با probe اختصاصی صرافی بررسی می‌شود؛ فقط اگر
 *    مجوز برداشت قطعاً بسته باشد فعال می‌شود (fail-closed).
 * ۲) توقف اضطراری و بستن تکی: درخواست‌های panic_requests با بالاترین اولویت اجرا و نتیجه
 *    واقعی هر نماد ثبت می‌شود؛ «موفق» فقط وقتی اعلام می‌شود که واقعاً بسته شده باشد.
 *
 * وابستگی‌ها تزریق می‌شوند تا بدون صرافی واقعی تست شوند.
 */
import { decryptCredentials, type EncryptedField } from "./risk";
import {
  createExchangeClient,
  panicCloseAllPositions,
  verifyNoWithdrawPermission,
  type ExchangeLike,
  type PermissionProbe,
  type SupportedExchange,
} from "./exchange";

export type Query = (sql: string, params?: unknown[]) => Promise<{ rows: any[]; rowCount?: number | null }>;

export interface KeyRow {
  id: string;
  user_id: string;
  exchange: SupportedExchange;
  api_key_encrypted: string;
  api_key_iv_hex: string;
  api_key_auth_tag_hex: string;
  api_secret_encrypted: string;
  api_secret_iv_hex: string;
  api_secret_auth_tag_hex: string;
}

export interface Deps {
  query: Query;
  masterKeyHex: string;
  makeClient?: (exchange: SupportedExchange, apiKey: string, secret: string) => any;
  /** probe اختصاصی هر صرافی؛ تا روی Sandbox تأیید نشده، تعریف نمی‌شود و کلید رد می‌شود */
  probes?: Partial<Record<SupportedExchange, PermissionProbe>>;
}

function creds(row: KeyRow, masterKeyHex: string) {
  const f = (enc: string, iv: string, tag: string): EncryptedField => ({ encryptedHex: enc, ivHex: iv, authTagHex: tag });
  return decryptCredentials(
    {
      apiKey: f(row.api_key_encrypted, row.api_key_iv_hex, row.api_key_auth_tag_hex),
      secret: f(row.api_secret_encrypted, row.api_secret_iv_hex, row.api_secret_auth_tag_hex),
    },
    masterKeyHex,
    { userId: row.user_id, exchange: row.exchange }
  );
}

const defaultClient = (exchange: SupportedExchange, apiKey: string, secret: string) =>
  createExchangeClient({ exchange, apiKey, secret } as Parameters<typeof createExchangeClient>[0]);

const log = (q: Query, userId: string, tone: string, title: string, body: string) =>
  q(`INSERT INTO activity_log (user_id, tone, title, body) VALUES ($1, $2, $3, $4)`, [userId, tone, title, body]);

export async function verifyPendingKeys(d: Deps): Promise<number> {
  const { rows } = await d.query(
    `SELECT * FROM exchange_api_keys WHERE NOT is_active AND NOT withdraw_disabled_verified AND last_synced_at IS NULL LIMIT 20`
  );
  for (const row of rows as KeyRow[]) {
    let res: { valid: boolean; reason?: string };
    let balance: number | null = null;
    try {
      const c = creds(row, d.masterKeyHex);
      const client = (d.makeClient ?? defaultClient)(row.exchange, c.apiKey, c.secret);
      res = await verifyNoWithdrawPermission(client, d.probes?.[row.exchange]);
      if (res.valid) {
        const bal = (await client.fetchBalance()) as { total?: Record<string, number> };
        balance = Number(bal?.total?.USDT ?? 0);
      }
    } catch (e) {
      res = { valid: false, reason: e instanceof Error ? e.message : "DECRYPT_OR_CLIENT_ERROR" };
    }
    await d.query(
      `UPDATE exchange_api_keys SET is_active = $2, withdraw_disabled_verified = $2, last_balance_usdt = $3, last_synced_at = NOW() WHERE id = $1`,
      [row.id, res.valid, balance]
    );
    await log(
      d.query,
      row.user_id,
      res.valid ? "long" : "short",
      res.valid ? `کلید ${row.exchange} تأیید شد` : `کلید ${row.exchange} رد شد`,
      res.valid
        ? "مجوز برداشت بسته است؛ می‌توانید ربات را فعال کنید."
        : res.reason === "WITHDRAW_PERMISSION_MUST_BE_DISABLED"
          ? "این کلید مجوز برداشت دارد. کلید جدید فقط با خواندن و معامله بسازید."
          : "نبود مجوز برداشت قابل تأیید نبود؛ کلید فعال نشد."
    );
  }
  return rows.length;
}

export async function processPanicRequests(d: Deps): Promise<number> {
  const { rows } = await d.query(
    `UPDATE panic_requests SET status = 'RUNNING'
      WHERE id IN (SELECT id FROM panic_requests WHERE status = 'QUEUED' ORDER BY created_at LIMIT 10 FOR UPDATE SKIP LOCKED)
  RETURNING id, user_id, symbol`
  );
  for (const req of rows as Array<{ id: string; user_id: string; symbol: string | null }>) {
    const keys = await d.query(`SELECT * FROM exchange_api_keys WHERE user_id = $1 AND is_active`, [req.user_id]);
    const perExchange: Record<string, unknown> = {};
    let failed = 0;
    let closed = 0;
    for (const row of keys.rows as KeyRow[]) {
      try {
        const c = creds(row, d.masterKeyHex);
        const client = (d.makeClient ?? defaultClient)(row.exchange, c.apiKey, c.secret) as Required<Pick<ExchangeLike, "fetchPositions" | "createOrder">> &
          Pick<ExchangeLike, "cancelAllOrders">;
        const scoped = req.symbol
          ? { ...client, fetchPositions: async () => (await client.fetchPositions()).filter((p) => p.symbol === req.symbol) }
          : client;
        const r = await panicCloseAllPositions(scoped);
        perExchange[row.exchange] = r;
        closed += r.closedCount;
        failed += r.failed.length;
      } catch (e) {
        perExchange[row.exchange] = { error: e instanceof Error ? e.message : String(e) };
        failed += 1;
      }
    }
    const status = failed === 0 ? "DONE" : closed > 0 ? "PARTIAL" : "FAILED";
    await d.query(`UPDATE panic_requests SET status = $2, result = $3, finished_at = NOW() WHERE id = $1`, [req.id, status, JSON.stringify(perExchange)]);
    await log(
      d.query,
      req.user_id,
      status === "DONE" ? "long" : "short",
      req.symbol ? `بستن ${req.symbol}: ${status === "DONE" ? "انجام شد" : "ناموفق"}` : `توقف اضطراری: ${closed} پوزیشن بسته شد`,
      failed ? `${failed} مورد بسته نشد؛ جزئیات در گزارش. لطفاً در صرافی بررسی کنید.` : "همه سفارش‌های شرطی باقی‌مانده هم لغو شد."
    );
  }
  return rows.length;
}

/** هشدار تلگرام به کاربر (اگر ربات تلگرامش وصل باشد). شکست ارسال، حلقه را متوقف نمی‌کند. */
export function telegramNotifier(query: Query, token = process.env.TELEGRAM_BOT_TOKEN, fetchFn: typeof fetch = fetch, fallbackChat = process.env.TELEGRAM_CHAT_ID || undefined) {
  return async (userId: string, text: string): Promise<boolean> => {
    if (!token) return false;
    const { rows } = await query(`SELECT telegram_chat_id FROM telegram_links WHERE user_id = $1 AND is_active`, [userId]);
    // حالت اپراتور (Paper روی GitHub Actions): اگر کاربر چت متصل ندارد، TELEGRAM_CHAT_ID
    const chat = rows[0]?.telegram_chat_id ?? fallbackChat;
    if (!chat) return false;
    try {
      const r = await fetchFn(`https://api.telegram.org/bot${token}/sendMessage`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ chat_id: String(chat), text }),
        signal: AbortSignal.timeout(8000),
      });
      return r.ok;
    } catch {
      return false;
    }
  };
}

/**
 * پیکربندی کلاینت عمومی قیمت. Binance اسپات از data-api.binance.vision (فقط داده بازار، بدون 451 روی IP آمریکا
 * مثل GitHub Actions) و فقط بازار اسپات بارگذاری می‌شود (بدون fapi/dapi که از آمریکا مسدود است).
 */
export function publicClientConfig(id: string, marketType: string): Record<string, unknown> {
  const cfg: Record<string, unknown> = { enableRateLimit: true, options: { defaultType: marketType === "FUTURES" ? "swap" : "spot" } };
  if (id === "binance" && marketType !== "FUTURES") {
    cfg.urls = { api: { public: process.env.BINANCE_PUBLIC_API ?? "https://data-api.binance.vision/api/v3" } };
    cfg.options = { defaultType: "spot", fetchMarkets: { types: ["spot"] } };
  }
  return cfg;
}

/**
 * Venue هر ربات: PAPER با PaperExchange و قیمت عمومی CCXT (بدون کلید)، LIVE با کلید رمزگشایی‌شده کاربر.
 * صرافی قیمت Paper با PAPER_PRICE_EXCHANGE (شناسه CCXT، پیش‌فرض binance) عوض می‌شود.
 */
export async function makeVenueFactory(query: Query, masterKeyHex: string) {
  const ccxt = (await import("ccxt")).default as unknown as Record<string, new (cfg: Record<string, unknown>) => any>;
  const { paperVenue, liveVenue } = await import("./runner");
  const publicClients: Record<string, any> = {};
  const feedFor = (marketType: string) => {
    const id = process.env.PAPER_PRICE_EXCHANGE ?? "binance";
    const key = `${id}:${marketType}`;
    publicClients[key] ??= new ccxt[id](publicClientConfig(id, marketType));
    return async (symbol: string) => {
      const t = await publicClients[key].fetchTicker(symbol);
      return { bid: t.bid ?? undefined, ask: t.ask ?? undefined, last: t.last ?? undefined };
    };
  };
  const initialCash = Number(process.env.PAPER_INITIAL_USDT ?? 10_000);
  const takerFee = Number(process.env.LIVE_TAKER_FEE ?? 0.001);
  const slippage = Number(process.env.LIVE_SLIPPAGE_EST ?? 0.0005);
  return async (bot: import("./runner").Bot) => {
    // VT20: حساب Paper دقیقاً با نقد برابر بودجه شروع می‌شود تا دفتر و حساب قابل تطبیق باشند
    if (bot.exec_mode === "PAPER") return paperVenue(query, bot, feedFor(bot.market_type), bot.strategy_key === "VT20" ? Number(bot.capital_budget_usdt) : initialCash);
    if (process.env.ALLOW_REAL_ORDERS !== "1") throw new Error("LIVE_TRADING_DISABLED");
    if (!bot.exchange_key_id) throw new Error("LIVE_BOT_WITHOUT_EXCHANGE_KEY");
    const { rows } = await query(`SELECT * FROM exchange_api_keys WHERE id = $1 AND user_id = $2 AND is_active`, [bot.exchange_key_id, bot.follower_id]);
    if (!rows[0]) throw new Error("EXCHANGE_KEY_NOT_ACTIVE");
    const c = creds(rows[0] as KeyRow, masterKeyHex);
    const client = createExchangeClient({ exchange: rows[0].exchange, apiKey: c.apiKey, secret: c.secret } as Parameters<typeof createExchangeClient>[0]);
    if (bot.market_type === "SPOT") (client as any).options = { ...(client as any).options, defaultType: "spot" };
    return liveVenue(client as any, bot, { takerFee, slippage }, query);
  };
}

/** pg ماژول CommonJS است؛ در اجرای ESM (tsx) Client زیر default است. */
async function pgClient(): Promise<typeof import("pg").Client> {
  const m = (await import("pg")) as unknown as { Client?: typeof import("pg").Client; default?: { Client: typeof import("pg").Client } };
  return (m.Client ?? m.default!.Client) as typeof import("pg").Client;
}

/**
 * یک تیک کامل و خروج (برای cron، مثل GitHub Actions): صف توقف اضطراری، تأیید کلیدها و یک بار runOnce
 * (Kill Switch، سقف روزانه، اجرای تصمیم VT20، Equity روزانه، گزارش هفتگی، تطبیق حسابداری).
 * کد خروج ۱ اگر runner برای رباتی ERROR داد، تا اجرای workflow قرمز شود.
 */
export async function runOneShot(): Promise<number> {
  const Client = await pgClient();
  const pg = new Client({ connectionString: process.env.DATABASE_URL });
  await pg.connect();
  try {
    const deps: Deps = { query: (s, p) => pg.query(s, p as unknown[]), masterKeyHex: process.env.MASTER_KEY_HEX ?? "" };
    if (process.env.ALLOW_REAL_ORDERS === "1") await processPanicRequests(deps);
    await verifyPendingKeys(deps);
    const { runOnce } = await import("./runner");
    const res = await runOnce({ query: deps.query, venueFor: await makeVenueFactory(deps.query, deps.masterKeyHex), notify: telegramNotifier(deps.query) });
    for (const r of res) console.log(JSON.stringify(r));
    console.log(`one-shot tick: ${res.length} bot(s)`);
    return res.some((r) => r.action === "ERROR") ? 1 : 0;
  } finally {
    await pg.end();
  }
}

/** حلقه اصلی: LISTEN برای واکنش فوری + پیمایش هر ۵ ثانیه به‌عنوان پشتیبان. */
export async function main(): Promise<void> {
  const Client = await pgClient();
  const masterKeyHex = process.env.MASTER_KEY_HEX ?? "";
  const pg = new Client({ connectionString: process.env.DATABASE_URL });
  await pg.connect();
  const deps: Deps = { query: (s, p) => pg.query(s, p as unknown[]), masterKeyHex };
  let busy = false;
  const tick = async () => {
    if (busy) return;
    busy = true;
    try {
      if (process.env.ALLOW_REAL_ORDERS === "1") await processPanicRequests(deps); // اولویت با بستن
      await verifyPendingKeys(deps);
    } catch (e) {
      console.error("worker tick failed", e);
    } finally {
      busy = false;
    }
  };
  await pg.query("LISTEN panic_requests");
  pg.on("notification", () => void tick());
  setInterval(() => void tick(), 5000);
  await tick();

  // حلقه ربات‌ها (لایو و Paper، یک مسیر): پایش ریسک، Kill Switch، سقف روزانه، اجرای سیگنال — هر ۶۰ ثانیه
  const { runOnce } = await import("./runner");
  const runnerDeps = { query: deps.query, venueFor: await makeVenueFactory(deps.query, masterKeyHex), notify: telegramNotifier(deps.query) };
  let running = false;
  const botTick = async () => {
    if (running) return;
    running = true;
    try {
      const res = await runOnce(runnerDeps);
      for (const r of res) if (r.action !== "NONE") console.log("bot", r);
    } catch (e) {
      console.error("runner tick failed", e);
    } finally {
      running = false;
    }
  };
  setInterval(() => void botTick(), Number(process.env.RUNNER_INTERVAL_MS ?? 60_000));
  await botTick();
}

if (process.argv[1]?.endsWith("worker.ts") || process.argv[1]?.endsWith("worker.js")) {
  if (process.argv.includes("--once")) {
    runOneShot().then(
      (code) => process.exit(code),
      (e) => {
        console.error(e);
        process.exit(1);
      },
    );
  } else {
    void main();
  }
}
