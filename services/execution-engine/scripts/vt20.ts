/**
 * عملیات ربات VT20 (Paper Trading):
 *
 *   npx tsx scripts/vt20.ts create --email you@example.com [--budget 1000] [--create-user]   # ساخت ربات PAPER (فعال)
 *   npx tsx scripts/vt20.ts link-telegram --email you@example.com --chat-id 123456789
 *   npx tsx scripts/vt20.ts status [--bot <id>]
 *   npx tsx scripts/vt20.ts needs-decision                                     # yes/no (برای workflow ساعتی)
 *   npx tsx scripts/vt20.ts stop --bot <id> [--reason "..."]                 # توقف دستی + پیام تلگرام
 *
 * با DATABASE_URL و (برای پیام) TELEGRAM_BOT_TOKEN.
 */
import pg from "pg";
import { telegramNotifier } from "../src/worker";

const arg = (k: string) => {
  const i = process.argv.indexOf(`--${k}`);
  return i > 0 ? process.argv[i + 1] : undefined;
};

async function main() {
  const cmd = process.argv[2];
  const c = new pg.Client({ connectionString: process.env.DATABASE_URL });
  await c.connect();
  const q = (s: string, p?: unknown[]) => c.query(s, p as unknown[]);
  const notify = telegramNotifier(q);
  const userId = async () => {
    const email = arg("email");
    if (!email) throw new Error("--email required");
    const r = await q(`SELECT id FROM users WHERE email = $1`, [email]);
    if (r.rows[0]) return r.rows[0].id as string;
    if (!process.argv.includes("--create-user")) throw new Error(`user ${email} not found (در وب ثبت‌نام کنید یا --create-user)`);
    // کاربر اپراتور بدون رمز قابل ورود (فقط مالک ربات Paper)
    const c2 = await q(`INSERT INTO users (email, password_hash, full_name) VALUES ($1, '!disabled', 'VT20 operator') RETURNING id`, [email]);
    console.log(`operator user created: ${email}`);
    return c2.rows[0].id as string;
  };
  try {
    if (cmd === "create") {
      const uid = await userId();
      const budget = Number(arg("budget") ?? 1000);
      const ex = await q(`SELECT id FROM copy_subscriptions WHERE follower_id=$1 AND strategy_key='VT20' AND status IN ('ACTIVE','PAUSED_RISK')`, [uid]);
      if (ex.rows.length) throw new Error(`VT20 bot already exists: ${ex.rows[0].id}`);
      const r = await q(
        `INSERT INTO copy_subscriptions (follower_id, source_type, capital_budget_usdt, exec_mode, market_type, strategy_key, max_leverage,
                                         kill_drawdown_pct, daily_stop_loss_pct, risk_equity_basis)
         VALUES ($1,'AUTO_BOT',$2,'PAPER','SPOT','VT20',1,10,5,'BOT') RETURNING id`,
        [uid, budget],
      );
      console.log(`VT20 PAPER bot created: ${r.rows[0].id} (budget ${budget} USDT). پیام شروع با اولین تیک runner ارسال می‌شود.`);
    } else if (cmd === "link-telegram") {
      const uid = await userId();
      const chat = arg("chat-id");
      if (!chat) throw new Error("--chat-id required");
      await q(
        `INSERT INTO telegram_links (user_id, telegram_chat_id, link_token, is_active, linked_at) VALUES ($1,$2,$3,TRUE,NOW())
         ON CONFLICT (user_id) DO UPDATE SET telegram_chat_id=EXCLUDED.telegram_chat_id, is_active=TRUE, linked_at=NOW()`,
        [uid, chat, `manual-${uid}`],
      );
      const ok = await notify(uid, "✅ اتصال تلگرام به ربات VT20 برقرار شد.");
      console.log(ok ? "linked; test message sent" : "linked, but sending failed (TELEGRAM_BOT_TOKEN?)");
    } else if (cmd === "needs-decision") {
      // برای workflow ساعتی: آیا ربات فعال VT20 بدون تصمیم امروز هست؟ (yes/no روی stdout)
      const { rows } = await q(
        `SELECT COUNT(*)::int AS n FROM copy_subscriptions s WHERE s.source_type='AUTO_BOT' AND s.strategy_key='VT20' AND s.status='ACTIVE'
           AND NOT EXISTS (SELECT 1 FROM rotation_decisions d WHERE d.subscription_id=s.id AND d.day_utc=(NOW() AT TIME ZONE 'UTC')::date)`,
      );
      console.log(rows[0].n > 0 ? "yes" : "no");
    } else if (cmd === "status") {
      const bot = arg("bot");
      const { rows } = await q(
        `SELECT s.id, s.status, s.paused_reason, s.exec_mode, s.capital_budget_usdt, r.last_equity_usdt, r.hwm_equity_usdt, r.updated_at
           FROM copy_subscriptions s LEFT JOIN bot_risk_state r ON r.subscription_id = s.id
          WHERE s.strategy_key='VT20' ${bot ? "AND s.id = $1" : ""} ORDER BY s.created_at`,
        bot ? [bot] : [],
      );
      for (const b of rows) {
        const dec = (await q(`SELECT day_utc::text, status, regime_on, rebalance, exposure, summary FROM rotation_decisions WHERE subscription_id=$1 ORDER BY day_utc DESC LIMIT 3`, [b.id])).rows;
        const open = (await q(`SELECT symbol, SUM(qty) AS qty, SUM(qty*entry_price) AS cost FROM trades_ledger WHERE subscription_id=$1 AND status='OPEN' GROUP BY 1 ORDER BY 3 DESC`, [b.id])).rows;
        const days = (await q(`SELECT COUNT(*) AS n, MIN(day_utc)::text AS first FROM rotation_decisions WHERE subscription_id=$1 AND status IN ('DONE','PARTIAL')`, [b.id])).rows[0];
        console.log(JSON.stringify({ bot: b, test_days: Number(days.n), first_day: days.first, last_decisions: dec, open }, null, 1));
      }
    } else if (cmd === "stop") {
      const bot = arg("bot");
      if (!bot) throw new Error("--bot required");
      const reason = arg("reason") ?? "توقف دستی";
      const r = await q(`UPDATE copy_subscriptions SET status='STOPPED', paused_reason=$2, paused_at=NOW() WHERE id=$1 RETURNING follower_id`, [bot, `MANUAL_STOP: ${reason}`]);
      if (!r.rows[0]) throw new Error("bot not found");
      await q(`INSERT INTO bot_risk_events (subscription_id, kind, detail) VALUES ($1,'STOPPED',$2)`, [bot, JSON.stringify({ reason })]);
      await notify(r.rows[0].follower_id, `⏹ ربات VT20 متوقف شد (${reason}). پوزیشن‌های Paper دست نخورد؛ تصمیم و اجرای روزانه دیگر انجام نمی‌شود.`);
      console.log("stopped");
    } else {
      console.log("usage: create | link-telegram | status | stop  (see header)");
    }
  } finally {
    await c.end();
  }
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
