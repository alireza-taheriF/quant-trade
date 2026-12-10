import ccxt, { Exchange } from "ccxt";
import { checkRiskGuards, RiskConfig } from "./risk";

// CoinEx از ۲۹ سپتامبر ۲۰۲۶ معامله را متوقف کرد و از CCXT ۴٫۵ حذف شده است؛ پشتیبانی برداشته شد.
export type SupportedExchange = "BINGX" | "TOOBIT" | "LBANK";
export type MarketType = "SPOT" | "FUTURES";
export type TradeSide = "LONG" | "SHORT";

export interface ExchangeCredentials {
  exchange: SupportedExchange;
  apiKey: string;
  secret: string;
  password?: string;
  sandbox?: boolean;
}

export interface OrderRequest {
  symbol: string; // "BTC/USDT:USDT" برای فیوچرز یا "BTC/USDT" برای اسپات
  marketType: MarketType;
  side: TradeSide;
  marginUsdt: number;
  leverage: number;
  signalPrice: number;
  stopLoss: number;
  takeProfit: number;
  /** شناسه یکتای سفارش (مثلاً `qt-${jobId}`) برای جلوگیری از سفارش تکراری در retry صف */
  clientOrderId?: string;
}

/** حداقل سطحی از CCXT که این ماژول لازم دارد؛ تست‌ها همین را mock می‌کنند. */
export interface ExchangeLike {
  has?: Record<string, unknown>;
  fetchTicker(symbol: string): Promise<{ last?: number; bid?: number; ask?: number }>;
  createOrder(
    symbol: string,
    type: string,
    side: "buy" | "sell",
    amount: number,
    price?: number,
    params?: Record<string, unknown>
  ): Promise<{ id: string; average?: number; filled?: number }>;
  setLeverage?(leverage: number, symbol: string): Promise<unknown>;
  loadMarkets?(): Promise<unknown>;
  market?(symbol: string): { limits?: { amount?: { min?: number }; cost?: { min?: number } }; contractSize?: number };
  amountToPrecision?(symbol: string, amount: number): string;
  fetchPositions?(symbols?: string[]): Promise<Array<{ symbol?: string; contracts?: number; side?: string }>>;
  cancelAllOrders?(symbol: string): Promise<unknown>;
}

type ExchangeCtor = new (cfg: Record<string, unknown>) => Exchange;

export function createExchangeClient(creds: ExchangeCredentials): Exchange {
  const registry = ccxt as unknown as Record<string, ExchangeCtor | undefined>;
  // نکته امنیتی: نسخه قبلی برای TOOBIT به کلاس BingX برمی‌گشت؛ یعنی کلید Toobit
  // کاربر به سرور BingX فرستاده می‌شد. اگر صرافی در CCXT نیست باید خطا بدهیم.
  const ExchangeClass = registry[creds.exchange.toLowerCase()];
  if (!ExchangeClass) {
    throw new Error(`EXCHANGE_NOT_SUPPORTED_BY_CCXT:${creds.exchange}`);
  }

  const client = new ExchangeClass({
    apiKey: creds.apiKey,
    secret: creds.secret,
    password: creds.password,
    enableRateLimit: true,
    options: { defaultType: "swap" },
  });

  if (creds.sandbox) {
    // اگر صرافی Sandbox ندارد، CCXT خطا می‌دهد؛ بی‌صدا روی حساب واقعی نرویم.
    client.setSandboxMode(true);
  }
  return client;
}

// ───────────────────────── بررسی مجوز برداشت ─────────────────────────

export type PermissionProbe = (client: unknown) => Promise<{ withdraw: boolean } | null>;

/**
 * CCXT برای مجوزهای کلید متد یکپارچه ندارد. هر صرافی باید probe اختصاصی خود را
 * (با endpoint مخصوص همان صرافی) داشته باشد که روی Sandbox تأیید شده باشد.
 * تا وقتی probe وجود ندارد، کلید رد می‌شود (fail-closed). نسخه قبلی در این حالت
 * فقط fetchBalance می‌زد و کلید را معتبر اعلام می‌کرد.
 */
export async function verifyNoWithdrawPermission(
  client: { fetchBalance(): Promise<unknown>; fetchApiKeyPermissions?: () => Promise<{ withdraw?: boolean }> },
  probe?: PermissionProbe
): Promise<{ valid: boolean; reason?: string }> {
  try {
    let perms: { withdraw?: boolean } | null = null;
    if (probe) perms = await probe(client);
    else if (typeof client.fetchApiKeyPermissions === "function") perms = await client.fetchApiKeyPermissions();

    if (!perms || typeof perms.withdraw !== "boolean") {
      return { valid: false, reason: "WITHDRAW_PERMISSION_UNVERIFIABLE" };
    }
    if (perms.withdraw) {
      return { valid: false, reason: "WITHDRAW_PERMISSION_MUST_BE_DISABLED" };
    }
    await client.fetchBalance();
    return { valid: true };
  } catch (err) {
    return { valid: false, reason: err instanceof Error ? err.message : "INVALID_API_CREDENTIALS" };
  }
}

// ───────────────────────── اجرای سفارش ─────────────────────────

export type ExecutionResult =
  | { executed: false; reason: string }
  | {
      executed: true;
      orderId: string;
      filledPrice: number;
      effectiveLeverage: number;
      amount: number;
      protection: "ATTACHED" | "SEPARATE_ORDERS";
    };

function validateBrackets(side: TradeSide, price: number, sl: number, tp: number): string | null {
  if (!(sl > 0) || !(tp > 0)) return "INVALID_SL_TP";
  if (side === "LONG" && !(sl < price && price < tp)) return "SL_TP_WRONG_SIDE";
  if (side === "SHORT" && !(tp < price && price < sl)) return "SL_TP_WRONG_SIDE";
  return null;
}

/**
 * اجرای امن معامله: قفل‌های ریسک، گرد کردن حجم به دقت بازار، و ثبت SL/TP روی خود صرافی.
 *
 * - در CCXT، `stopLoss: {triggerPrice}` و `takeProfit: {triggerPrice}` SL/TP را به
 *   سفارش ورود وصل می‌کنند. در مقابل `stopLossPrice`/`takeProfitPrice` خودِ سفارش
 *   را به سفارش شرطی تبدیل می‌کنند؛ نسخه قبلی همین را می‌فرستاد، یعنی سفارش ورود
 *   عملاً یک سفارش حد ضرر بود و پوزیشنی باز نمی‌شد (یا بدتر، رفتار نامعلوم).
 * - اگر صرافی SL/TP متصل را پشتیبانی نکند، بعد از ورود دو سفارش شرطی reduceOnly
 *   جدا ثبت می‌شود. اگر ثبت محافظ شکست بخورد، پوزیشن فوراً بسته می‌شود تا هیچ
 *   پوزیشن بی‌محافظی باز نماند.
 */
export async function executeGuardedOrder(
  client: ExchangeLike,
  req: OrderRequest,
  riskConfig: RiskConfig
): Promise<ExecutionResult> {
  const ticker = await client.fetchTicker(req.symbol);
  // قیمت اجرای واقعی market: برای خرید ask و برای فروش bid
  const marketPrice = (req.side === "LONG" ? ticker.ask : ticker.bid) ?? ticker.last;
  if (!marketPrice || !(marketPrice > 0)) return { executed: false, reason: "NO_MARKET_PRICE" };

  const guard = checkRiskGuards(riskConfig, req.leverage, req.signalPrice, marketPrice);
  if (!guard.allowed) return { executed: false, reason: guard.reason ?? "RISK_REJECTED" };

  const bracketError = validateBrackets(req.side, marketPrice, req.stopLoss, req.takeProfit);
  if (bracketError) return { executed: false, reason: bracketError };

  const effLeverage = req.marketType === "SPOT" ? 1 : guard.effectiveLeverage;
  if (req.marketType === "SPOT" && req.side === "SHORT") {
    return { executed: false, reason: "SPOT_SHORT_NOT_SUPPORTED" };
  }

  if (typeof client.loadMarkets === "function") await client.loadMarkets();
  const market = typeof client.market === "function" ? client.market(req.symbol) : undefined;

  const contractSize = market?.contractSize ?? 1;
  const rawAmount = (req.marginUsdt * effLeverage) / marketPrice / contractSize;
  const amount =
    typeof client.amountToPrecision === "function"
      ? Number(client.amountToPrecision(req.symbol, rawAmount))
      : Math.floor(rawAmount * 1e6) / 1e6;

  const minAmount = market?.limits?.amount?.min ?? 0;
  const minCost = market?.limits?.cost?.min ?? 0;
  if (!(amount > 0) || amount < minAmount || amount * contractSize * marketPrice < minCost) {
    return { executed: false, reason: "BELOW_EXCHANGE_MINIMUM" };
  }

  if (req.marketType === "FUTURES" && typeof client.setLeverage === "function") {
    await client.setLeverage(effLeverage, req.symbol);
  }

  const orderSide = req.side === "LONG" ? "buy" : "sell";
  const closeSide = req.side === "LONG" ? "sell" : "buy";
  const baseParams: Record<string, unknown> = {};
  if (req.clientOrderId) baseParams.clientOrderId = req.clientOrderId;

  const canAttach = req.marketType === "FUTURES" && client.has?.createOrderWithTakeProfitAndStopLoss === true;

  if (canAttach) {
    const order = await client.createOrder(req.symbol, "market", orderSide, amount, undefined, {
      ...baseParams,
      stopLoss: { triggerPrice: req.stopLoss },
      takeProfit: { triggerPrice: req.takeProfit },
    });
    return {
      executed: true,
      orderId: order.id,
      filledPrice: order.average ?? marketPrice,
      effectiveLeverage: effLeverage,
      amount,
      protection: "ATTACHED",
    };
  }

  const order = await client.createOrder(req.symbol, "market", orderSide, amount, undefined, baseParams);
  const filled = order.filled && order.filled > 0 ? order.filled : amount;
  const reduce = req.marketType === "FUTURES" ? { reduceOnly: true } : {};

  try {
    await client.createOrder(req.symbol, "market", closeSide, filled, undefined, {
      ...reduce,
      stopLossPrice: req.stopLoss,
    });
    await client.createOrder(req.symbol, "market", closeSide, filled, undefined, {
      ...reduce,
      takeProfitPrice: req.takeProfit,
    });
  } catch (err) {
    // پوزیشن بدون محافظ نمی‌ماند
    await client.createOrder(req.symbol, "market", closeSide, filled, undefined, reduce).catch(() => undefined);
    if (typeof client.cancelAllOrders === "function") {
      await client.cancelAllOrders(req.symbol).catch(() => undefined);
    }
    return {
      executed: false,
      reason: `PROTECTION_FAILED_POSITION_CLOSED:${err instanceof Error ? err.message : "unknown"}`,
    };
  }

  return {
    executed: true,
    orderId: order.id,
    filledPrice: order.average ?? marketPrice,
    effectiveLeverage: effLeverage,
    amount: filled,
    protection: "SEPARATE_ORDERS",
  };
}

// ───────────────────────── Panic Close ─────────────────────────

export interface PanicCloseResult {
  closedCount: number;
  closedSymbols: string[];
  failed: Array<{ symbol: string; error: string }>;
}

/**
 * بستن فوری همه پوزیشن‌ها. همه سفارش‌ها هم‌زمان فرستاده می‌شوند (نه پشت‌سرهم)،
 * شکست یک نماد بقیه را متوقف نمی‌کند، و هر نماد ناموفق یک بار دوباره تلاش
 * می‌شود. بعد از بستن، سفارش‌های شرطی باقی‌مانده (SL/TP) لغو می‌شوند.
 * خروجی failed باید به کاربر گزارش شود؛ هرگز بستن موفق اعلام نکنیم وقتی نشده.
 */
export async function panicCloseAllPositions(
  client: Required<Pick<ExchangeLike, "fetchPositions" | "createOrder">> & Pick<ExchangeLike, "cancelAllOrders">
): Promise<PanicCloseResult> {
  const positions = await client.fetchPositions();
  const open = positions.filter((p) => p.symbol && Math.abs(Number(p.contracts ?? 0)) > 0);

  const closeOne = async (p: (typeof open)[number]) => {
    const qty = Math.abs(Number(p.contracts));
    const side = p.side === "short" ? "buy" : "sell";
    try {
      await client.createOrder(p.symbol!, "market", side, qty, undefined, { reduceOnly: true });
    } catch {
      await client.createOrder(p.symbol!, "market", side, qty, undefined, { reduceOnly: true });
    }
  };

  const results = await Promise.allSettled(open.map(closeOne));
  const closedSymbols: string[] = [];
  const failed: PanicCloseResult["failed"] = [];
  results.forEach((r, i) => {
    const symbol = open[i].symbol!;
    if (r.status === "fulfilled") closedSymbols.push(symbol);
    else failed.push({ symbol, error: r.reason instanceof Error ? r.reason.message : String(r.reason) });
  });

  if (typeof client.cancelAllOrders === "function") {
    await Promise.allSettled(closedSymbols.map((s) => client.cancelAllOrders!(s)));
  }

  return { closedCount: closedSymbols.length, closedSymbols, failed };
}
