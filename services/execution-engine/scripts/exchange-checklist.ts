/**
 * چک‌لیست بند ۲.۱ docs/rfc-review.md روی حساب واقعی کوچک یا Sandbox.
 *
 * پیش‌فرض فقط‌خواندنی است. سفارش واقعی فقط با --live-order و کوچک‌ترین حجم مجاز
 * فرستاده می‌شود و بلافاصله با reduceOnly بسته می‌شود.
 *
 *   EXCHANGE=COINEX API_KEY=... API_SECRET=... npx tsx scripts/exchange-checklist.ts
 *   EXCHANGE=BINGX  API_KEY=... API_SECRET=... npx tsx scripts/exchange-checklist.ts --live-order --symbol DOGE/USDT:USDT
 *
 * کلید را فقط روی ساب‌اکانت آزمایشی با موجودی کم و بدون مجوز برداشت بسازید.
 */
import { createExchangeClient, type SupportedExchange } from "../src/exchange";

const args = new Set(process.argv.slice(2));
const symbolArg = process.argv[process.argv.indexOf("--symbol") + 1];
const exchange = (process.env.EXCHANGE ?? "").toUpperCase() as SupportedExchange;
const live = args.has("--live-order");
const symbol = args.has("--symbol") ? symbolArg : "DOGE/USDT:USDT";

type Row = { item: string; result: string; ok: boolean | null };
const rows: Row[] = [];
const rec = (item: string, ok: boolean | null, result: string) => {
  rows.push({ item, ok, result });
  console.log(`${ok === null ? "INFO" : ok ? "PASS" : "FAIL"}  ${item}: ${result}`);
};

async function main() {
  if (!["COINEX", "BINGX", "TOOBIT", "LBANK"].includes(exchange) || !process.env.API_KEY || !process.env.API_SECRET) {
    console.error("EXCHANGE, API_KEY and API_SECRET are required");
    process.exit(2);
  }
  const c: any = createExchangeClient({ exchange, apiKey: process.env.API_KEY, secret: process.env.API_SECRET } as any);
  await c.loadMarkets();
  rec("market exists", !!c.markets[symbol], symbol);
  rec("has.createOrderWithTakeProfitAndStopLoss", null, String(c.has?.createOrderWithTakeProfitAndStopLoss));
  rec("has.fetchApiKeyPermissions", null, String(c.has?.fetchApiKeyPermissions));

  try {
    const perms = typeof c.fetchApiKeyPermissions === "function" ? await c.fetchApiKeyPermissions() : null;
    rec("withdraw permission readable", perms ? typeof perms.withdraw === "boolean" : false, JSON.stringify(perms));
    if (perms) rec("withdraw disabled", perms.withdraw === false, String(perms.withdraw));
  } catch (e) {
    rec("withdraw permission readable", false, (e as Error).message + " → یک probe اختصاصی با endpoint خود صرافی لازم است");
  }

  const bal = await c.fetchBalance();
  rec("balance readable", true, `USDT ${bal?.total?.USDT ?? 0}`);

  try {
    const mode = typeof c.fetchPositionMode === "function" ? await c.fetchPositionMode(symbol) : null;
    rec("position mode is one-way", mode ? mode.hedged === false : null, JSON.stringify(mode));
  } catch (e) {
    rec("position mode", null, (e as Error).message);
  }

  if (!live) {
    console.log("\nفقط‌خواندنی اجرا شد. برای آزمون سفارش واقعی با حداقل حجم: --live-order");
    return;
  }

  const m = c.market(symbol);
  const ticker = await c.fetchTicker(symbol);
  const px = Number(ticker.last);
  const minAmt = Math.max(Number(m.limits?.amount?.min ?? 0), Number(m.limits?.cost?.min ?? 5) / px);
  const amount = Number(c.amountToPrecision(symbol, minAmt * 1.05));
  const sl = Number(c.priceToPrecision(symbol, px * 0.97));
  const tp = Number(c.priceToPrecision(symbol, px * 1.03));
  const cid = `qt-check-${Date.now()}`;
  rec("test order size", null, `${amount} @ ~${px} (SL ${sl} / TP ${tp})`);

  try {
    await c.createOrder(symbol, "market", "buy", amount, undefined, {
      clientOrderId: cid,
      stopLoss: { triggerPrice: sl },
      takeProfit: { triggerPrice: tp },
    });
    rec("entry with attached SL/TP accepted", true, cid);
    const open = await c.fetchOpenOrders(symbol);
    rec("SL/TP visible as open conditional orders", open.length >= 2, `${open.length} open orders`);
  } catch (e) {
    rec("entry with attached SL/TP accepted", false, (e as Error).message);
  } finally {
    const pos = (await c.fetchPositions([symbol])).filter((p: any) => Math.abs(Number(p.contracts ?? 0)) > 0);
    for (const p of pos) {
      await c.createOrder(symbol, "market", p.side === "short" ? "buy" : "sell", Math.abs(Number(p.contracts)), undefined, { reduceOnly: true });
    }
    await c.cancelAllOrders(symbol).catch(() => undefined);
    const left = (await c.fetchPositions([symbol])).filter((p: any) => Math.abs(Number(p.contracts ?? 0)) > 0);
    rec("reduceOnly close + cancelAllOrders leaves nothing open", left.length === 0, `${left.length} positions left`);
  }
}

main()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => {
    const failed = rows.filter((r) => r.ok === false).length;
    console.log(`\n${rows.length} checks, ${failed} failed`);
    if (failed) process.exitCode = 1;
  });
