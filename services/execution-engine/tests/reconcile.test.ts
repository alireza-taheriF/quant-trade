import { describe, expect, it } from "vitest";
import { reconcilePosition } from "../src/reconcile";

const pos = { side: "LONG" as const, qty: 2, entryPrice: 100 };

describe("Ledger reconciliation", () => {
  it("attributes a manual close in the exchange to the bot position", () => {
    const r = reconcilePosition(pos, [{ id: "1", side: "sell", amount: 2, price: 110, feeUsdt: 0.2 }], 0);
    expect(r.realizedNetPnlUsdt).toBe(19.8);
    expect(r.sources).toEqual(["MANUAL"]);
    expect(r.remainingQty).toBe(0);
    expect(r.conflict).toBe(false);
  });

  it("handles a partial bot TP plus a manual close of the rest", () => {
    const r = reconcilePosition(
      pos,
      [
        { id: "1", side: "sell", amount: 1, price: 120, feeUsdt: 0, clientOrderId: "qt-tp" },
        { id: "2", side: "sell", amount: 1, price: 90, feeUsdt: 0 },
      ],
      0
    );
    expect(r.realizedNetPnlUsdt).toBe(10);
    expect(r.sources.sort()).toEqual(["BOT", "MANUAL"]);
  });

  it("ignores fills beyond the bot's share and flags manual additions as a conflict", () => {
    const r = reconcilePosition(pos, [{ id: "1", side: "buy", amount: 3, price: 101, feeUsdt: 0 }], 5);
    expect(r.closedQty).toBe(0);
    expect(r.conflict).toBe(true);
  });

  it("reports quantity that vanished without fills (e.g. missed liquidation feed)", () => {
    const r = reconcilePosition(pos, [], 0);
    expect(r.unexplainedQty).toBe(2);
  });
});
