import { describe, expect, it, vi } from "vitest";
import { executeGuardedOrder, panicCloseAllPositions, verifyNoWithdrawPermission } from "../src/exchange";

const risk = {
  followerBalanceUsdt: 2000,
  dailyRealizedLossUsdt: 0,
  dailyStopLossPct: 5,
  maxLeverage: 5,
  maxSlippagePct: 0.5,
};
const longReq = {
  symbol: "SOL/USDT:USDT",
  marketType: "FUTURES" as const,
  side: "LONG" as const,
  marginUsdt: 200,
  leverage: 20,
  signalPrice: 100,
  stopLoss: 96,
  takeProfit: 110,
  clientOrderId: "qt-job-1",
};

describe("API key permission check", () => {
  it("rejects keys with withdraw permission", async () => {
    const res = await verifyNoWithdrawPermission({
      fetchBalance: vi.fn().mockResolvedValue({}),
      fetchApiKeyPermissions: vi.fn().mockResolvedValue({ withdraw: true }),
    });
    expect(res).toEqual({ valid: false, reason: "WITHDRAW_PERMISSION_MUST_BE_DISABLED" });
  });

  it("fails closed when permissions cannot be verified", async () => {
    const res = await verifyNoWithdrawPermission({ fetchBalance: vi.fn().mockResolvedValue({}) });
    expect(res).toEqual({ valid: false, reason: "WITHDRAW_PERMISSION_UNVERIFIABLE" });
  });

  it("accepts keys a probe confirms are trade-only", async () => {
    const res = await verifyNoWithdrawPermission(
      { fetchBalance: vi.fn().mockResolvedValue({}) },
      async () => ({ withdraw: false })
    );
    expect(res.valid).toBe(true);
  });
});

describe("Guarded execution", () => {
  it("attaches SL/TP with the unified stopLoss/takeProfit params and caps leverage", async () => {
    const createOrder = vi.fn().mockResolvedValue({ id: "ord_123", average: 100.2 });
    const setLeverage = vi.fn().mockResolvedValue({});
    const client = {
      has: { createOrderWithTakeProfitAndStopLoss: true },
      fetchTicker: vi.fn().mockResolvedValue({ last: 100.2, ask: 100.2, bid: 100.1 }),
      setLeverage,
      createOrder,
    };

    const res = await executeGuardedOrder(client, longReq, risk);
    expect(res.executed).toBe(true);
    if (res.executed) {
      expect(res.effectiveLeverage).toBe(5);
      expect(res.protection).toBe("ATTACHED");
    }
    expect(setLeverage).toHaveBeenCalledWith(5, "SOL/USDT:USDT");
    expect(createOrder).toHaveBeenCalledOnce();
    const params = createOrder.mock.calls[0][5];
    expect(params).toMatchObject({
      clientOrderId: "qt-job-1",
      stopLoss: { triggerPrice: 96 },
      takeProfit: { triggerPrice: 110 },
    });
    expect(params).not.toHaveProperty("stopLossPrice");
  });

  it("places separate reduce-only SL/TP orders when attaching is not supported", async () => {
    const createOrder = vi.fn().mockResolvedValue({ id: "o", filled: 9.98 });
    const client = { has: {}, fetchTicker: vi.fn().mockResolvedValue({ last: 100.2 }), createOrder };
    const res = await executeGuardedOrder(client, longReq, risk);
    expect(res.executed && res.protection).toBe("SEPARATE_ORDERS");
    expect(createOrder).toHaveBeenCalledTimes(3);
    expect(createOrder.mock.calls[1][5]).toEqual({ reduceOnly: true, stopLossPrice: 96 });
    expect(createOrder.mock.calls[2][5]).toEqual({ reduceOnly: true, takeProfitPrice: 110 });
  });

  it("closes the position immediately if protective orders fail", async () => {
    const createOrder = vi
      .fn()
      .mockResolvedValueOnce({ id: "entry", filled: 9.98 })
      .mockRejectedValueOnce(new Error("trigger rejected"))
      .mockResolvedValue({ id: "close" });
    const client = { has: {}, fetchTicker: vi.fn().mockResolvedValue({ last: 100.2 }), createOrder };
    const res = await executeGuardedOrder(client, longReq, risk);
    expect(res.executed).toBe(false);
    expect(createOrder.mock.calls[2]).toEqual(["SOL/USDT:USDT", "market", "sell", 9.98, undefined, { reduceOnly: true }]);
  });

  it("rejects SL/TP on the wrong side of price and orders below exchange minimum", async () => {
    const client = { fetchTicker: vi.fn().mockResolvedValue({ last: 100 }), createOrder: vi.fn() };
    const wrong = await executeGuardedOrder(client, { ...longReq, stopLoss: 105 }, risk);
    expect(wrong).toEqual({ executed: false, reason: "SL_TP_WRONG_SIDE" });

    const small = await executeGuardedOrder(
      { ...client, market: () => ({ limits: { cost: { min: 5000 } } }) },
      longReq,
      risk
    );
    expect(small).toEqual({ executed: false, reason: "BELOW_EXCHANGE_MINIMUM" });
    expect(client.createOrder).not.toHaveBeenCalled();
  });
});

describe("Panic Close", () => {
  it("closes all open positions, reports failures, and cancels leftover orders", async () => {
    const createOrder = vi.fn(async (symbol: string) => {
      if (symbol === "ETH/USDT:USDT") throw new Error("exchange down");
      return { id: "close" };
    });
    const cancelAllOrders = vi.fn().mockResolvedValue({});
    const res = await panicCloseAllPositions({
      fetchPositions: vi.fn().mockResolvedValue([
        { symbol: "BTC/USDT:USDT", contracts: 0.05, side: "long" },
        { symbol: "XRP/USDT:USDT", contracts: 0, side: "long" },
        { symbol: "ETH/USDT:USDT", contracts: 1, side: "long" },
        { symbol: "SOL/USDT:USDT", contracts: 10, side: "short" },
      ]),
      createOrder,
      cancelAllOrders,
    });
    expect(res.closedSymbols).toEqual(["BTC/USDT:USDT", "SOL/USDT:USDT"]);
    expect(res.failed).toEqual([{ symbol: "ETH/USDT:USDT", error: "exchange down" }]);
    expect(createOrder).toHaveBeenCalledWith("BTC/USDT:USDT", "market", "sell", 0.05, undefined, { reduceOnly: true });
    expect(createOrder).toHaveBeenCalledWith("SOL/USDT:USDT", "market", "buy", 10, undefined, { reduceOnly: true });
    expect(cancelAllOrders).toHaveBeenCalledTimes(2);
  });
});
