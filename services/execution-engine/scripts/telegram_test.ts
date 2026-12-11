/**
 * آزمون سریع تلگرام با توکن واقعی: همه انواع پیام VT20 را (با داده نمونه) به یک چت می‌فرستد.
 *
 *   TELEGRAM_BOT_TOKEN=123:ABC npx tsx scripts/telegram_test.ts --chat-id 123456789
 *   TELEGRAM_BOT_TOKEN=123:ABC npx tsx scripts/telegram_test.ts --find-chat     # آخرین چت‌هایی که به ربات پیام داده‌اند
 *
 * برای پیدا کردن chat id: اول در تلگرام به ربات خودتان /start بفرستید، بعد --find-chat.
 */
import { msgDecision, msgStart, msgWeekly } from "../src/rotation";
import type { Bot } from "../src/runner";

const token = process.env.TELEGRAM_BOT_TOKEN;
const arg = (k: string) => {
  const i = process.argv.indexOf(`--${k}`);
  return i > 0 ? process.argv[i + 1] : undefined;
};
const api = async (method: string, body?: unknown) => {
  const r = await fetch(`https://api.telegram.org/bot${token}/${method}`, {
    method: body ? "POST" : "GET",
    headers: { "content-type": "application/json" },
    body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(10000),
  });
  const j = (await r.json()) as { ok: boolean; result?: any; description?: string };
  if (!j.ok) throw new Error(`${method}: ${j.description}`);
  return j.result;
};

export function sampleMessages(): string[] {
  const bot = { exec_mode: "PAPER", kill_drawdown_pct: 10 } as unknown as Bot;
  const fills = [
    { symbol: "SOL/USDT", side: "BUY" as const, reason: "ENTER", qty: 0.5, price: 140, ref: 139.9, fee: 0.07 },
    { symbol: "DOGE/USDT", side: "BUY" as const, reason: "ENTER", qty: 300, price: 0.12, ref: 0.12, fee: 0.04 },
    { symbol: "LINK/USDT", side: "SELL" as const, reason: "ROTATE", qty: 3, price: 15, ref: 15.01, fee: 0.05 },
  ];
  return [
    "🧪 آزمون پیام‌های ربات VT20 (داده نمونه، نه معامله واقعی)",
    msgStart(bot, 1000),
    ...msgDecision({ regime_changed: "ON", rebalance: true, exposure: 0.31, scale: 0.42, regime_on: true }, fills, [], 1012.4),
    ...msgDecision({ regime_changed: null, rebalance: false, exposure: null, scale: null, regime_on: true },
      [{ symbol: "PEPE/USDT", side: "SELL", reason: "TRAIL", qty: 2_000_000, price: 0.0000091, ref: 0.0000092, fee: 0.02 }], [], 1003.1),
    ...msgDecision({ regime_changed: "OFF", rebalance: false, exposure: null, scale: null, regime_on: false },
      fills.map((f) => ({ ...f, side: "SELL" as const, reason: "REGIME_OFF" })), [], 998.2),
    msgWeekly({ equity: 1031.5, budget: 1000, hwm: 1045.2, weekStart: 1010.0, maxDd: 0.034, exposure: 312, fees: 1.84, orders: 9, days: 21, regimeOn: true }),
    `🛑 Kill Switch فعال شد (Paper)\nارزش ربات 899.00$، 10.10٪ زیر اوج 1000.00$.\n(نمونه)`,
    `⏹ ربات VT20 متوقف شد (نمونه).`,
  ];
}

async function main() {
  if (!token) throw new Error("TELEGRAM_BOT_TOKEN is not set");
  const me = await api("getMe");
  console.log(`bot: @${me.username}`);
  if (process.argv.includes("--find-chat")) {
    const ups = await api("getUpdates");
    const chats = new Map<string, string>();
    for (const u of ups) {
      const ch = u.message?.chat ?? u.my_chat_member?.chat;
      if (ch) chats.set(String(ch.id), ch.username ?? ch.title ?? ch.first_name ?? "");
    }
    console.log(chats.size ? [...chats].map(([id, n]) => `${id}  ${n}`).join("\n") : "هیچ چتی نیست؛ اول به ربات /start بفرستید.");
    return;
  }
  const chat = arg("chat-id");
  if (!chat) throw new Error("--chat-id required (or --find-chat)");
  for (const text of sampleMessages()) {
    await api("sendMessage", { chat_id: chat, text });
    await new Promise((r) => setTimeout(r, 400));
  }
  console.log(`sent ${sampleMessages().length} messages to ${chat}`);
}

if (process.argv[1]?.endsWith("telegram_test.ts")) {
  main().catch((e) => {
    console.error(e instanceof Error ? e.message : e);
    process.exit(1);
  });
}
