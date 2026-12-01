import { describe, expect, it, vi } from "vitest";
import {
  executeGuardedOrder,
  panicCloseAllPositions,
  verifyNoWithdrawPermission,
} from "../src/exchange";

describe("Exchange Connector Security, Execution & Panic Close", () => {
  it("rejects API keys that have withdraw permission enabled", async () => {
    const mockClient = {
      has: {},
      fetchBalance: vi.fn().mockResolvedValue({}),
      fetchApiKeyPermissions: vi.fn().mockResolvedValue({ withdraw: true }),
    };

    const res = await verifyNoWithdrawPermission(mockClient as never);
    expect(res.valid).toBe(false);
    expect(res.reason).toBe("WITHDRAW_PERMISSION_MUST_BE_DISABLED");
  });

  it("caps leverage, checks slippage, and places order with SL/TP", async () => {
    const createOrder = vi.fn().mockResolvedValue({ id: "ord_123" });
    const setLeverage = vi.fn().mockResolvedValue({});
    const mockClient = {
      fetchTicker: vi.fn().mockResolvedValue({ last: 100.2 }),
      setLeverage,
      createOrder,
    };

    const res = await executeGuardedOrder(
      mockClient as never,
      {
        symbol: "SOL/USDT:USDT",
        marketType: "FUTURES",
        side: "LONG",
        marginUsdt: 200,
        leverage: 20, // بیشتر از سقف مجاز کاربر
        signalPrice: 100,
        stopLoss: 96,
        takeProfit: 110,
      },
      {
        followerBalanceUsdt: 2000,
        dailyRealizedLossUsdt: 0,
        dailyStopLossPct: 5,
        maxLeverage: 5,
        maxSlippagePct: 0.5,
      }
    );

    expect(res.executed).toBe(true);
    if (res.executed) {
      expect(res.effectiveLeverage).toBe(5);
    }
    expect(setLeverage).toHaveBeenCalledWith(5, "SOL/USDT:USDT");
    expect(createOrder).toHaveBeenCalledOnce();
  });

  it("closes all open positions on Panic Close", async () => {
    const createOrder = vi.fn().mockResolvedValue({ id: "close_1" });
    const mockClient = {
      fetchPositions: vi.fn().mockResolvedValue([
        { symbol: "BTC/USDT:USDT", contracts: 0.05, side: "long" },
        { symbol: "ETH/USDT:USDT", contracts: 0, side: "long" },
        { symbol: "SOL/USDT:USDT", contracts: 10, side: "short" },
      ]),
      createOrder,
    };

    const res = await panicCloseAllPositions(mockClient as never);
    expect(res.closedCount).toBe(2);
    expect(res.closedSymbols).toEqual(["BTC/USDT:USDT", "SOL/USDT:USDT"]);
    expect(createOrder).toHaveBeenNthCalledWith(
      1,
      "BTC/USDT:USDT",
      "market",
      "sell",
      0.05,
      undefined,
      { reduceOnly: true }
    );
  });
});
