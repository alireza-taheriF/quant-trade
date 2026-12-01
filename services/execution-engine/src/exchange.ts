import ccxt, { Exchange } from "ccxt";
import { checkRiskGuards, RiskConfig } from "./risk";

export type SupportedExchange = "COINEX" | "BINGX" | "TOOBIT" | "LBANK";
export type MarketType = "SPOT" | "FUTURES";
export type TradeSide = "LONG" | "SHORT";

export interface ExchangeCredentials {
  exchange: SupportedExchange;
  apiKey: string;
  secret: string;
  sandbox?: boolean;
}

export interface OrderRequest {
  symbol: string; // مثال: "BTC/USDT:USDT" برای فیوچرز یا "BTC/USDT" برای اسپات
  marketType: MarketType;
  side: TradeSide;
  marginUsdt: number;
  leverage: number;
  signalPrice: number;
  stopLoss: number;
  takeProfit: number;
}

type ExchangeCtor = new (cfg: Record<string, unknown>) => Exchange;

export function createExchangeClient(creds: ExchangeCredentials): Exchange {
  const registry = ccxt as unknown as Record<string, ExchangeCtor | undefined>;
  const ExchangeClass =
    registry[creds.exchange.toLowerCase()] ??
    (creds.exchange === "TOOBIT" ? registry.bingx : undefined);

  if (!ExchangeClass) {
    throw new Error(`Exchange ${creds.exchange} is not available in this CCXT build.`);
  }

  const client = new ExchangeClass({
    apiKey: creds.apiKey,
    secret: creds.secret,
    enableRateLimit: true,
    options: { defaultType: "swap" },
  });

  if (creds.sandbox && typeof client.setSandboxMode === "function") {
    client.setSandboxMode(true);
  }
  return client;
}

/**
 * بررسی امنیتی هنگام ثبت کلید API:
 * اگر کلید دسترسی برداشت (Withdraw) داشته باشد، رد می‌شود.
 */
export async function verifyNoWithdrawPermission(
  client: Pick<Exchange, "fetchBalance" | "has"> & {
    fetchApiKeyPermissions?: () => Promise<{ withdraw?: boolean }>;
  }
): Promise<{ valid: boolean; reason?: string }> {
  try {
    if (typeof client.fetchApiKeyPermissions === "function") {
      const perms = await client.fetchApiKeyPermissions();
      if (perms?.withdraw === true) {
        return { valid: false, reason: "WITHDRAW_PERMISSION_MUST_BE_DISABLED" };
      }
    }
    await client.fetchBalance();
    return { valid: true };
  } catch (err) {
    return {
      valid: false,
      reason: err instanceof Error ? err.message : "INVALID_API_CREDENTIALS",
    };
  }
}

/**
 * اجرای امن معامله با اعمال قفل‌های ریسک و ثبت هم‌زمان SL/TP روی صرافی
 */
export async function executeGuardedOrder(
  client: Pick<Exchange, "fetchTicker" | "setLeverage" | "createOrder">,
  req: OrderRequest,
  riskConfig: RiskConfig
) {
  const ticker = await client.fetchTicker(req.symbol);
  const marketPrice = ticker.last ?? req.signalPrice;

  const guard = checkRiskGuards(riskConfig, req.leverage, req.signalPrice, marketPrice);
  if (!guard.allowed) {
    return { executed: false as const, reason: guard.reason };
  }

  const effLeverage = req.marketType === "SPOT" ? 1 : guard.effectiveLeverage;
  if (req.marketType === "FUTURES" && typeof client.setLeverage === "function") {
    await client.setLeverage(effLeverage, req.symbol);
  }

  const positionNotional = req.marginUsdt * effLeverage;
  const amount = Number((positionNotional / marketPrice).toFixed(6));
  const orderSide = req.side === "LONG" ? "buy" : "sell";

  const mainOrder = await client.createOrder(req.symbol, "market", orderSide, amount, undefined, {
    stopLossPrice: req.stopLoss,
    takeProfitPrice: req.takeProfit,
  });

  return {
    executed: true as const,
    orderId: mainOrder.id,
    filledPrice: marketPrice,
    effectiveLeverage: effLeverage,
    amount,
  };
}

/**
 * دکمه اضطراری Panic Close: بستن فوری تمام پوزیشن‌های باز کاربر
 */
export async function panicCloseAllPositions(
  client: Pick<Exchange, "fetchPositions" | "createOrder">
): Promise<{ closedCount: number; closedSymbols: string[] }> {
  const positions = await client.fetchPositions();
  const openPositions = positions.filter((p) => Math.abs(Number(p.contracts ?? 0)) > 0);

  const closedSymbols: string[] = [];
  for (const pos of openPositions) {
    const symbol = pos.symbol;
    if (!symbol) continue;
    const qty = Math.abs(Number(pos.contracts ?? 0));
    const closeSide = pos.side === "long" ? "sell" : "buy";
    await client.createOrder(symbol, "market", closeSide, qty, undefined, {
      reduceOnly: true,
    });
    closedSymbols.push(symbol);
  }

  return { closedCount: closedSymbols.length, closedSymbols };
}
