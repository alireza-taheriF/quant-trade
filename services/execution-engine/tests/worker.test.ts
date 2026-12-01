import { describe, expect, it } from "vitest";
import crypto from "crypto";
import { encryptCredentials } from "../src/risk";
import { processPanicRequests, verifyPendingKeys, type Query } from "../src/worker";

const MASTER = crypto.randomBytes(32).toString("hex");
const USER = "11111111-1111-1111-1111-111111111111";

function keyRow(exchange = "COINEX") {
  const enc = encryptCredentials({ apiKey: "AK-1234567890abcdef", secret: "SK-1234567890abcdef" }, MASTER, { userId: USER, exchange });
  return {
    id: "k1",
    user_id: USER,
    exchange,
    api_key_encrypted: enc.apiKey.encryptedHex,
    api_key_iv_hex: enc.apiKey.ivHex,
    api_key_auth_tag_hex: enc.apiKey.authTagHex,
    api_secret_encrypted: enc.secret.encryptedHex,
    api_secret_iv_hex: enc.secret.ivHex,
    api_secret_auth_tag_hex: enc.secret.authTagHex,
  };
}

function fakeDb(handlers: Array<[RegExp, (p: unknown[]) => unknown[]]>) {
  const calls: Array<{ sql: string; params: unknown[] }> = [];
  const query: Query = async (sql, params = []) => {
    calls.push({ sql, params });
    for (const [re, fn] of handlers) if (re.test(sql)) return { rows: fn(params) as any[] };
    return { rows: [] };
  };
  return { query, calls };
}

describe("verifyPendingKeys", () => {
  it("rejects keys when no exchange-specific probe exists (fail-closed)", async () => {
    const db = fakeDb([[/FROM exchange_api_keys WHERE NOT is_active/, () => [keyRow()]]]);
    const seen: string[] = [];
    await verifyPendingKeys({
      query: db.query,
      masterKeyHex: MASTER,
      makeClient: (_e, k, s) => {
        seen.push(k, s);
        return { fetchBalance: async () => ({ total: { USDT: 100 } }) };
      },
    });
    expect(seen).toEqual(["AK-1234567890abcdef", "SK-1234567890abcdef"]); // رمزگشایی با AAD درست
    const upd = db.calls.find((c) => c.sql.startsWith("UPDATE exchange_api_keys"))!;
    expect(upd.params[1]).toBe(false);
  });

  it("activates only when the probe proves withdraw is disabled", async () => {
    for (const [withdraw, expected] of [[false, true], [true, false]] as const) {
      const db = fakeDb([[/FROM exchange_api_keys WHERE NOT is_active/, () => [keyRow()]]]);
      await verifyPendingKeys({
        query: db.query,
        masterKeyHex: MASTER,
        makeClient: () => ({ fetchBalance: async () => ({ total: { USDT: 250 } }) }),
        probes: { COINEX: async () => ({ withdraw }) },
      });
      const upd = db.calls.find((c) => c.sql.startsWith("UPDATE exchange_api_keys"))!;
      expect(upd.params[1]).toBe(expected);
      expect(upd.params[2]).toBe(expected ? 250 : null);
    }
  });

  it("does not activate a key whose ciphertext was moved to another user", async () => {
    const row = { ...keyRow(), user_id: "22222222-2222-2222-2222-222222222222" };
    const db = fakeDb([[/FROM exchange_api_keys WHERE NOT is_active/, () => [row]]]);
    await verifyPendingKeys({ query: db.query, masterKeyHex: MASTER, probes: { COINEX: async () => ({ withdraw: false }) } });
    const upd = db.calls.find((c) => c.sql.startsWith("UPDATE exchange_api_keys"))!;
    expect(upd.params[1]).toBe(false);
  });
});

describe("processPanicRequests", () => {
  const positions = [
    { symbol: "BTC/USDT:USDT", contracts: 0.1, side: "long" },
    { symbol: "ETH/USDT:USDT", contracts: 2, side: "short" },
  ];

  it("closes everything and reports DONE", async () => {
    const orders: unknown[] = [];
    const db = fakeDb([
      [/UPDATE panic_requests SET status = 'RUNNING'/, () => [{ id: "p1", user_id: USER, symbol: null }]],
      [/FROM exchange_api_keys WHERE user_id/, () => [keyRow()]],
    ]);
    await processPanicRequests({
      query: db.query,
      masterKeyHex: MASTER,
      makeClient: () => ({
        fetchPositions: async () => positions,
        createOrder: async (...a: unknown[]) => (orders.push(a), { id: "o" }),
        cancelAllOrders: async () => ({}),
      }),
    });
    expect(orders).toHaveLength(2);
    const fin = db.calls.find((c) => c.sql.startsWith("UPDATE panic_requests SET status = $2"))!;
    expect(fin.params[1]).toBe("DONE");
  });

  it("closes only the requested symbol for a single-position close", async () => {
    const orders: any[] = [];
    const db = fakeDb([
      [/UPDATE panic_requests SET status = 'RUNNING'/, () => [{ id: "p2", user_id: USER, symbol: "ETH/USDT:USDT" }]],
      [/FROM exchange_api_keys WHERE user_id/, () => [keyRow()]],
    ]);
    await processPanicRequests({
      query: db.query,
      masterKeyHex: MASTER,
      makeClient: () => ({ fetchPositions: async () => positions, createOrder: async (...a: any[]) => (orders.push(a), { id: "o" }) }),
    });
    expect(orders.map((o) => o[0])).toEqual(["ETH/USDT:USDT"]);
    expect(orders[0][2]).toBe("buy"); // بستن شورت
  });

  it("never reports success when the exchange rejects the close", async () => {
    const db = fakeDb([
      [/UPDATE panic_requests SET status = 'RUNNING'/, () => [{ id: "p3", user_id: USER, symbol: null }]],
      [/FROM exchange_api_keys WHERE user_id/, () => [keyRow()]],
    ]);
    await processPanicRequests({
      query: db.query,
      masterKeyHex: MASTER,
      makeClient: () => ({
        fetchPositions: async () => positions,
        createOrder: async () => {
          throw new Error("EXCHANGE_DOWN");
        },
      }),
    });
    const fin = db.calls.find((c) => c.sql.startsWith("UPDATE panic_requests SET status = $2"))!;
    expect(fin.params[1]).toBe("FAILED");
    expect(String(fin.params[2])).toContain("EXCHANGE_DOWN");
  });
});
