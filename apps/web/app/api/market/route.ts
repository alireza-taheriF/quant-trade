import { NextResponse } from "next/server";
import { COINS } from "../../../lib/coins";
import { SAMPLE_SNAPSHOT, fearGreedLabel, type LiveQuote, type MarketSnapshot } from "../../../lib/universe";

/**
 * قیمت زنده از CoinGecko و شاخص ترس و طمع از alternative.me.
 * پاسخ ۶۰ ثانیه کش می‌شود؛ اگر منبع در دسترس نباشد داده نمونه با source="sample" برمی‌گردد
 * تا رابط کاربری هرگز قیمت ساختگی را «زنده» نشان ندهد.
 */
export const revalidate = 60;

const WANTED = new Set(COINS.map((c) => c.symbol));
// نمادهایی که در CoinGecko با نماد دیگری ثبت شده‌اند
const ALIAS: Record<string, string> = { "1000SATS": "SATS" };

async function getJson(url: string, ms = 7000): Promise<unknown> {
  const headers: Record<string, string> = { accept: "application/json" };
  const key = process.env.COINGECKO_API_KEY;
  if (key && url.includes("coingecko")) headers["x-cg-demo-api-key"] = key;
  const res = await fetch(url, { headers, signal: AbortSignal.timeout(ms), next: { revalidate: 60 } });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}

interface CgRow {
  symbol: string;
  current_price: number | null;
  price_change_percentage_24h: number | null;
  total_volume: number | null;
  market_cap: number | null;
  high_24h: number | null;
  low_24h: number | null;
}

export async function GET() {
  const snap: MarketSnapshot = { ...SAMPLE_SNAPSHOT, quotes: {}, updatedAt: Date.now() };

  const pages = await Promise.allSettled(
    [1, 2].map((page) =>
      getJson(
        `https://api.coingecko.com/api/v3/coins/markets?vs_currency=usd&order=market_cap_desc&per_page=250&page=${page}&price_change_percentage=24h`
      )
    )
  );
  for (const p of pages) {
    if (p.status !== "fulfilled" || !Array.isArray(p.value)) continue;
    for (const row of p.value as CgRow[]) {
      const raw = row.symbol?.toUpperCase();
      const sym = ALIAS[raw] ?? raw;
      if (!WANTED.has(sym) || snap.quotes[sym] || !(row.current_price && row.current_price > 0)) continue;
      const q: LiveQuote = {
        price: row.current_price,
        change24h: row.price_change_percentage_24h ?? 0,
        volume24h: row.total_volume ?? undefined,
        marketCap: row.market_cap ?? undefined,
        high24h: row.high_24h ?? undefined,
        low24h: row.low_24h ?? undefined,
      };
      snap.quotes[sym] = q;
    }
  }
  if (Object.keys(snap.quotes).length > 0) snap.source = "live";

  try {
    const fg = (await getJson("https://api.alternative.me/fng/?limit=1", 5000)) as { data?: { value: string }[] };
    const v = Number(fg.data?.[0]?.value);
    if (Number.isFinite(v)) {
      snap.fearGreed = { value: v, label: fearGreedLabel(v) };
      snap.fearGreedLive = true;
    }
  } catch {
    /* مقدار نمونه باقی می‌ماند */
  }

  return NextResponse.json(snap, {
    headers: { "cache-control": "public, s-maxage=60, stale-while-revalidate=120" },
  });
}
