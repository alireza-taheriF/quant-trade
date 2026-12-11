/**
 * بازپخش: هر خط ورودی stdin = {"now": ISO, "prices": {BASE: price}} → یک بار runOnce با PaperExchange
 * و قیمت‌های همان خط (bid = ask = last). خروجی هر خط: نتیجه runOnce + پیام‌های تلگرام آن تیک.
 * فقط برای آزمون هم‌خوانی شبیه‌ساز و runner (alpha4/replay_paper.py).
 *
 *   DATABASE_URL=... npx tsx scripts/replay_ticks.ts
 */
import readline from "node:readline";
import pg from "pg";
import { paperVenue, runOnce, type Bot } from "../src/runner";

async function main() {
  const client = new pg.Client({ connectionString: process.env.DATABASE_URL });
  await client.connect();
  const query = (s: string, p?: unknown[]) => client.query(s, p as unknown[]);
  let prices: Record<string, number> = {};
  let now = new Date();
  let msgs: string[] = [];
  const feed = async (sym: string) => {
    const p = prices[sym.split("/")[0]];
    if (!(p > 0)) throw new Error(`no price ${sym}`);
    return { bid: p, ask: p, last: p };
  };
  const deps = {
    query,
    venueFor: (bot: Bot) => paperVenue(query, bot, feed, Number(bot.capital_budget_usdt)),
    notify: async (_u: string, text: string) => (msgs.push(text), true),
    now: () => now,
  };
  const rl = readline.createInterface({ input: process.stdin });
  for await (const line of rl) {
    if (!line.trim()) continue;
    const m = JSON.parse(line);
    prices = m.prices;
    now = new Date(m.now);
    msgs = [];
    const res = await runOnce(deps);
    process.stdout.write(JSON.stringify({ res, msgs }) + "\n");
  }
  await client.end();
}

void main();
