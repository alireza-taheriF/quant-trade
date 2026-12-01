import { COINS, type CoinMeta } from "./coins";
import {
  DEFAULT_WEIGHTS,
  contrarianSentiment,
  generateSignal,
  type FactorScores,
  type Horizon,
  type Signal,
  type Weights,
} from "./engine";
import { buildHistory, trackRecord, type History, type TrackRecord } from "./market";

export interface LiveQuote {
  price: number;
  change24h: number;
  volume24h?: number;
  marketCap?: number;
  high24h?: number;
  low24h?: number;
}

export interface FearGreed {
  value: number;
  label: string;
}

export interface MarketSnapshot {
  source: "live" | "sample";
  updatedAt: number;
  fearGreed: FearGreed;
  fearGreedLive: boolean;
  quotes: Record<string, LiveQuote>;
}

export function fearGreedLabel(v: number): string {
  if (v <= 24) return "ترس شدید";
  if (v <= 44) return "ترس";
  if (v <= 55) return "خنثی";
  if (v <= 75) return "طمع";
  return "طمع شدید";
}

export const SAMPLE_SNAPSHOT: MarketSnapshot = {
  source: "sample",
  updatedAt: 0,
  fearGreed: { value: 34, label: fearGreedLabel(34) },
  fearGreedLive: false,
  quotes: {},
};

export interface CoinView extends CoinMeta {
  live: boolean;
  volume24h?: number;
  marketCap?: number;
}

export function coinViews(snap: MarketSnapshot): CoinView[] {
  return COINS.map((c) => {
    const q = snap.quotes[c.symbol];
    if (!q || !(q.price > 0)) return { ...c, live: false };
    return {
      ...c,
      price: q.price,
      change24h: q.change24h,
      atr: c.atr * (q.price / c.price),
      volume24h: q.volume24h,
      marketCap: q.marketCap,
      live: true,
    };
  });
}

export interface Analysis {
  coin: CoinView;
  history: History;
  track: TrackRecord;
  signal: Signal;
}

/** فاکتورهای «همین لحظه»: فاندامنتال از متادیتا، سنتیمنت از شاخص کل بازار، بقیه از آخرین کندل. */
export function currentFactors(coin: CoinView, h: History, fearGreed: number): FactorScores {
  const last = h.factors[h.factors.length - 1];
  return {
    fundamental: coin.fundamental,
    technical: Math.round(last.technical * 10) / 10,
    derivatives: Math.round(last.derivatives * 10) / 10,
    news: Math.round(last.news * 10) / 10,
    sentiment: contrarianSentiment(fearGreed),
  };
}

export function analyze(coin: CoinView, horizon: Horizon, fearGreed: number, weights?: Weights): Analysis {
  const history = buildHistory(coin.symbol, coin.price, coin.atr, coin.fundamental, horizon);
  const w = weights ?? DEFAULT_WEIGHTS[horizon];
  const track = trackRecord(history, coin.symbol, w);
  const signal = generateSignal({
    symbol: coin.symbol,
    price: coin.price,
    atr: coin.atr,
    factors: currentFactors(coin, history, fearGreed),
    historicalAccuracy: track.winRate,
    horizon,
    weights: w,
  });
  return { coin, history, track, signal };
}

export const CATEGORY_FA: Record<string, string> = {
  L1: "لایه ۱",
  L0: "لایه ۰",
  L2: "لایه ۲",
  DeFi: "دیفای",
  Meme: "میم",
  AI: "هوش مصنوعی",
  Gaming: "گیمینگ",
  Infra: "زیرساخت",
  Oracle: "اوراکل",
  Payments: "پرداخت",
  Privacy: "حریم خصوصی",
  Exchange: "توکن صرافی",
  RWA: "دارایی واقعی",
  Storage: "ذخیره‌سازی",
  LSD: "استیکینگ نقد",
  NFT: "NFT",
  BTCFi: "اکوسیستم بیت‌کوین",
  DePIN: "DePIN",
  Social: "اجتماعی",
  Fan: "هواداری",
  Wallet: "کیف پول",
  CeFi: "سی‌فای",
  DeSci: "علم غیرمتمرکز",
};
