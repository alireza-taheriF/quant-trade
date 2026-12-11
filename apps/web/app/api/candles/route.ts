import { NextResponse } from "next/server";
import ccxt from "ccxt";

/**
 * کندل برای نمودار و واچ‌لیست، از لایه CCXT (مستقل از صرافی).
 * صرافی‌ها به ترتیب DATA_EXCHANGES (شناسه‌های CCXT، پیش‌فرض "binance,bingx") امتحان می‌شوند و
 * DATA_MARKET_TYPE (spot | swap) نوع بازار را تعیین می‌کند. فقط کندل‌های بسته‌شده برگردانده می‌شوند.
 * اگر هیچ صرافی جواب ندهد 502؛ رابط کاربری داده نمونه را با برچسب «نمونه» نشان می‌دهد، نه به‌عنوان زنده.
 */
export const runtime = "nodejs";
export const revalidate = 30;

const TF_MS: Record<string, number> = { "15m": 900_000, "30m": 1_800_000, "1h": 3_600_000, "4h": 14_400_000, "1d": 86_400_000 };
type Ex = { fetchOHLCV(symbol: string, tf: string, since?: number, limit?: number): Promise<number[][]> };
const clients = new Map<string, Ex>();

function client(id: string, marketType: string): Ex {
  const key = `${id}:${marketType}`;
  if (!clients.has(key)) {
    const Ctor = (ccxt as unknown as Record<string, new (cfg: Record<string, unknown>) => Ex>)[id];
    if (!Ctor) throw new Error(`unknown exchange ${id}`);
    // Binance اسپات از data-api.binance.vision: سرورهای آمریکایی Vercel از api.binance.com خطای 451 می‌گیرند
    const binanceSpot = id === "binance" && marketType === "spot";
    clients.set(
      key,
      new Ctor({
        enableRateLimit: true,
        timeout: 7000,
        options: binanceSpot ? { defaultType: "spot", fetchMarkets: { types: ["spot"] } } : { defaultType: marketType },
        ...(binanceSpot ? { urls: { api: { public: process.env.BINANCE_PUBLIC_API ?? "https://data-api.binance.vision/api/v3" } } } : {}),
      }),
    );
  }
  return clients.get(key)!;
}

export async function GET(req: Request) {
  const u = new URL(req.url);
  const sym = (u.searchParams.get("symbol") ?? "").toUpperCase();
  const tf = u.searchParams.get("tf") ?? "1h";
  const limit = Math.min(1000, Math.max(60, Number(u.searchParams.get("limit")) || 400));
  if (!/^[A-Z0-9]{2,15}$/.test(sym) || !TF_MS[tf]) return NextResponse.json({ error: "bad_request" }, { status: 400 });
  const marketType = process.env.DATA_MARKET_TYPE === "swap" ? "swap" : "spot";
  const symbol = marketType === "swap" ? `${sym}/USDT:USDT` : `${sym}/USDT`;
  const exchanges = (process.env.DATA_EXCHANGES ?? "binance,bingx").split(",").map((s) => s.trim()).filter(Boolean);
  const now = Date.now();
  for (const id of exchanges) {
    try {
      const rows = await client(id, marketType).fetchOHLCV(symbol, tf, undefined, limit + 1);
      const candles = rows
        .filter((k) => k[0] + TF_MS[tf] <= now) // کندل جاری حذف
        .slice(-limit)
        .map((k) => ({ t: k[0], o: k[1], h: k[2], l: k[3], c: k[4], v: k[5] * k[4] }));
      if (candles.length >= 30) return NextResponse.json({ symbol: sym, tf, source: id, candles });
    } catch {
      /* صرافی بعدی */
    }
  }
  return NextResponse.json({ error: "unavailable" }, { status: 502 });
}
