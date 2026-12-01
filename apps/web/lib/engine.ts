/**
 * نسخه TypeScript موتور تحلیل (services/quant-engine/engine/formula.py).
 * هر تغییری در فرمول پایتون باید اینجا هم اعمال شود؛ تست‌های پایتون مرجع‌اند.
 */

export type Horizon = "SHORT_TERM" | "LONG_TERM";
export type Direction = "LONG" | "SHORT" | "NEUTRAL";
export type MarketType = "SPOT" | "FUTURES";

export interface FactorScores {
  fundamental: number;
  technical: number;
  derivatives: number;
  news: number;
  sentiment: number;
}
export type FactorKey = keyof FactorScores;
export type Weights = FactorScores;

export const FACTOR_KEYS: FactorKey[] = ["fundamental", "technical", "derivatives", "news", "sentiment"];

export const FACTOR_META: Record<FactorKey, { label: string; short: string; hint: string }> = {
  fundamental: {
    label: "پشتوانه و آنلاک",
    short: "فاندامنتال",
    hint: "سرمایه‌گذاران (VCها)، کیفیت تیم و فشار عرضه از آزادسازی توکن",
  },
  technical: { label: "تکنیکال", short: "تکنیکال", hint: "روند EMA، مومنتوم RSI و هیستوگرام MACD" },
  derivatives: {
    label: "دیتای فیوچرز",
    short: "فیوچرز",
    hint: "نرخ فاندینگ، تغییر Open Interest و نسبت لانگ به شورت",
  },
  news: { label: "اخبار لحظه‌ای", short: "اخبار", hint: "سنتیمنت و شدت خبر با افت زمانی نمایی" },
  sentiment: {
    label: "ترس و طمع",
    short: "سنتیمنت",
    hint: "شاخص ترس و طمع با منطق معکوس: ترس شدید = فرصت خرید",
  },
};

/** وزن‌های پیش‌فرض، برابر با DEFAULT_WEIGHTS در formula.py (درصد). */
export const DEFAULT_WEIGHTS: Record<Horizon, Weights> = {
  SHORT_TERM: { fundamental: 10, technical: 35, derivatives: 30, news: 15, sentiment: 10 },
  LONG_TERM: { fundamental: 40, technical: 25, derivatives: 10, news: 15, sentiment: 10 },
};

export const LONG_THRESHOLD = 60;
export const SHORT_THRESHOLD = 40;
export const NEWS_PRIOR_WEIGHT = 0.25;

export const clamp = (v: number, lo = 0, hi = 100) => Math.max(lo, Math.min(hi, v));
const r2 = (n: number) => Math.round(n * 100) / 100;

export interface NewsItem {
  sentiment: number;
  impact: number;
  hoursAgo: number;
}

export function computeNewsScore(items: NewsItem[], horizon: Horizon): number {
  if (!items.length) return 50;
  const lambda = horizon === "SHORT_TERM" ? 0.05 : 0.01;
  let ws = 0;
  let tw = 0;
  for (const it of items) {
    const w = clamp(it.impact, 0, 1) * Math.exp(-lambda * Math.max(0, it.hoursAgo));
    ws += clamp(it.sentiment, -1, 1) * w;
    tw += w;
  }
  return r2(clamp(50 + 50 * (ws / (tw + NEWS_PRIOR_WEIGHT))));
}

export function contrarianSentiment(fearGreed: number): number {
  return r2(100 - clamp(fearGreed));
}

export function normalizeWeights(w: Weights): Weights {
  const total = FACTOR_KEYS.reduce((s, k) => s + Math.max(0, w[k]), 0);
  if (total <= 0) throw new Error("Sum of weights must be positive.");
  return Object.fromEntries(FACTOR_KEYS.map((k) => [k, Math.max(0, w[k]) / total])) as unknown as Weights;
}

export function compositeScore(f: FactorScores, w: Weights): number {
  const n = normalizeWeights(w);
  return r2(FACTOR_KEYS.reduce((s, k) => s + n[k] * clamp(f[k]), 0));
}

export function directionOf(score: number): Direction {
  return score >= LONG_THRESHOLD ? "LONG" : score <= SHORT_THRESHOLD ? "SHORT" : "NEUTRAL";
}

/** همگرایی پنج فاکتور: انحراف معیار کمتر = هم‌جهتی بیشتر. */
export function alignmentScore(f: FactorScores): number {
  const vals = FACTOR_KEYS.map((k) => clamp(f[k]));
  const mean = vals.reduce((a, b) => a + b, 0) / vals.length;
  const std = Math.sqrt(vals.reduce((a, b) => a + (b - mean) ** 2, 0) / vals.length);
  return clamp(100 * (1 - std / 50));
}

/**
 * نرخ برد تاریخی با انقباض بیزی به سمت میانگین کل.
 * کوینی با ۵ سیگنال و ۵ برد، ۱۰۰٪ نشان داده نمی‌شود: (wins + k·p̄) / (n + k).
 */
export function shrunkWinRate(wins: number, n: number, prior = 45, k = 5): number {
  if (n <= 0) return prior;
  return r2(((wins + (k * prior) / 100) / (n + k)) * 100);
}

export interface PriceRange {
  current: number;
  entryLow: number;
  entryHigh: number;
  stopLoss: number;
  tp1: number;
  tp2: number;
  tp3: number;
}

export interface Signal {
  symbol: string;
  horizon: Horizon;
  direction: Direction;
  actionable: boolean;
  totalScore: number;
  /** «دقت واقعی»: نیمی نرخ برد تاریخی (منقبض‌شده)، نیمی همگرایی لحظه‌ای فاکتورها */
  confidence: number;
  alignment: number;
  historicalAccuracy: number;
  range: PriceRange;
  factors: FactorScores;
}

export function generateSignal(args: {
  symbol: string;
  price: number;
  atr: number;
  factors: FactorScores;
  historicalAccuracy: number;
  horizon: Horizon;
  weights?: Weights;
}): Signal {
  const { symbol, price, atr, factors, horizon } = args;
  if (!(price > 0) || !(atr > 0)) throw new Error("Price and ATR must be positive.");
  const weights = args.weights ?? DEFAULT_WEIGHTS[horizon];
  const totalScore = compositeScore(factors, weights);
  const direction = directionOf(totalScore);
  const alignment = alignmentScore(factors);
  const hist = clamp(args.historicalAccuracy);
  const confidence = r2(0.5 * hist + 0.5 * alignment);

  const step = atr * (horizon === "SHORT_TERM" ? 1 : 2.2);
  const floor = (v: number) => Math.max(1e-8, v);
  const range: PriceRange =
    direction === "SHORT"
      ? {
          current: price,
          entryLow: price - 0.1 * step,
          entryHigh: price + 0.3 * step,
          stopLoss: price + 1.5 * step,
          tp1: floor(price - 1.5 * step),
          tp2: floor(price - 3 * step),
          tp3: floor(price - 4.5 * step),
        }
      : {
          current: price,
          entryLow: floor(price - 0.3 * step),
          entryHigh: price + 0.1 * step,
          stopLoss: floor(price - 1.5 * step),
          tp1: price + 1.5 * step,
          tp2: price + 3 * step,
          tp3: price + 4.5 * step,
        };

  return {
    symbol: symbol.toUpperCase(),
    horizon,
    direction,
    actionable: direction !== "NEUTRAL",
    totalScore,
    confidence,
    alignment: r2(alignment),
    historicalAccuracy: r2(hist),
    range,
    factors,
  };
}

export interface PnlInput {
  marginUsd: number;
  leverage: number;
  entry: number;
  target: number;
  stopLoss: number;
  side: "LONG" | "SHORT";
  market: MarketType;
  feeRatePerSide?: number;
  fundingRate8h?: number;
  holdHours?: number;
}

export interface PnlResult {
  positionSize: number;
  effectiveLeverage: number;
  exchangeFee: number;
  funding: number;
  netProfit: number;
  roiPct: number;
  netLossAtSl: number;
  slRoiPct: number;
  riskReward: number;
  liquidationPrice: number | null;
  /** آیا حد ضرر قبل از قیمت لیکوئید فعال می‌شود؟ */
  slBeforeLiquidation: boolean;
}

/** برابر با calculate_trade_pnl در formula.py. */
export function calculatePnl(i: PnlInput): PnlResult {
  if (!(i.marginUsd > 0) || !(i.entry > 0)) throw new Error("Margin and entry must be positive.");
  const fee = i.feeRatePerSide ?? 0.0005;
  const fr = i.fundingRate8h ?? 0.0001;
  const hold = Math.max(0, i.holdHours ?? 24);
  const lev = i.market === "SPOT" ? 1 : Math.max(1, Math.floor(i.leverage));
  const size = i.marginUsd * lev;

  const long = i.side === "LONG";
  const targetPct = long ? (i.target - i.entry) / i.entry : (i.entry - i.target) / i.entry;
  const slPct = long ? (i.stopLoss - i.entry) / i.entry : (i.entry - i.stopLoss) / i.entry;
  const liq =
    i.market === "SPOT" || lev === 1
      ? null
      : long
        ? i.entry * (1 - 1 / lev + 0.005)
        : i.entry * (1 + 1 / lev - 0.005);

  const exchangeFee = size * fee * 2;
  const funding = i.market === "SPOT" ? 0 : size * fr * (hold / 8);
  const netProfit = size * targetPct - exchangeFee - funding;
  const netLoss = size * slPct - exchangeFee - funding;
  const riskAbs = netLoss < 0 ? Math.abs(netLoss) : 1e-9;
  const slBeforeLiq = liq === null ? true : long ? i.stopLoss > liq : i.stopLoss < liq;

  return {
    positionSize: r2(size),
    effectiveLeverage: lev,
    exchangeFee: Math.round(exchangeFee * 1e4) / 1e4,
    funding: Math.round(funding * 1e4) / 1e4,
    netProfit: r2(netProfit),
    roiPct: r2((netProfit / i.marginUsd) * 100),
    netLossAtSl: r2(netLoss),
    slRoiPct: r2((netLoss / i.marginUsd) * 100),
    riskReward: netProfit > 0 ? r2(netProfit / riskAbs) : 0,
    liquidationPrice: liq,
    slBeforeLiquidation: slBeforeLiq,
  };
}

export interface BacktestOptions {
  initialCapital?: number;
  entryThreshold?: number;
  exitThreshold?: number;
  feeRate?: number;
  allowShort?: boolean;
  shortEntryThreshold?: number;
  shortExitThreshold?: number;
  executionLag?: number;
}

export interface BacktestTrade {
  side: "LONG" | "SHORT";
  entryIndex: number;
  exitIndex: number;
  entryPrice: number;
  exitPrice: number;
  pnl: number;
  pnlPct: number;
}

export interface BacktestReport {
  initialCapital: number;
  finalCapital: number;
  totalReturnPct: number;
  buyHoldReturnPct: number;
  totalTrades: number;
  wins: number;
  winRatePct: number;
  profitFactor: number;
  maxDrawdownPct: number;
  exposurePct: number;
  openPosition: "LONG" | "SHORT" | null;
  equityCurve: number[];
  trades: BacktestTrade[];
}

/** برابر با run_backtest در formula.py: اجرا در کندل بعد، Drawdown روی ارزش لحظه‌ای. */
export function runBacktest(closes: number[], scores: number[], o: BacktestOptions = {}): BacktestReport {
  if (closes.length !== scores.length || closes.length < 5) {
    throw new Error("Closes and scores must have equal length >= 5.");
  }
  const initial = o.initialCapital ?? 10000;
  const entryT = o.entryThreshold ?? 60;
  const exitT = o.exitThreshold ?? 45;
  const feeRate = o.feeRate ?? 0.0005;
  const allowShort = o.allowShort ?? false;
  const sEntry = o.shortEntryThreshold ?? 40;
  const sExit = o.shortExitThreshold ?? 55;
  const lag = o.executionLag ?? 1;

  let capital = initial;
  let position = 0;
  let entryPrice = 0;
  let entryIndex = 0;
  let wins = 0;
  let losses = 0;
  let gw = 0;
  let gl = 0;
  let peak = initial;
  let mdd = 0;
  let barsIn = 0;
  let pending: number | null = null;
  let pendingAt = -1;
  const curve: number[] = [];
  const trades: BacktestTrade[] = [];

  const fill = (target: number, price: number, i: number) => {
    if (position !== 0 && target !== position) {
      const pct = (position * (price - entryPrice)) / entryPrice;
      const net = capital * pct - capital * feeRate * 2;
      trades.push({
        side: position === 1 ? "LONG" : "SHORT",
        entryIndex,
        exitIndex: i,
        entryPrice,
        exitPrice: price,
        pnl: r2(net),
        pnlPct: r2((net / capital) * 100),
      });
      capital += net;
      if (net > 0) {
        wins += 1;
        gw += net;
      } else {
        losses += 1;
        gl += Math.abs(net);
      }
      position = 0;
    }
    if (target !== 0 && position === 0) {
      position = target;
      entryPrice = price;
      entryIndex = i;
    }
  };
  const mark = (p: number) => (position === 0 ? capital : capital * (1 + (position * (p - entryPrice)) / entryPrice));

  for (let i = 0; i < closes.length; i += 1) {
    const price = closes[i];
    const score = scores[i];
    if (pending !== null && i >= pendingAt) {
      const t = pending;
      pending = null;
      fill(t, price, i);
    }
    let desired: number | null = null;
    if (position === 0) {
      if (score >= entryT) desired = 1;
      else if (allowShort && score <= sEntry) desired = -1;
    } else if (position === 1 && score <= exitT) {
      desired = allowShort && score <= sEntry ? -1 : 0;
    } else if (position === -1 && score >= sExit) {
      desired = score >= entryT ? 1 : 0;
    }
    if (desired !== null) {
      pending = desired;
      pendingAt = i + lag;
      if (lag === 0) {
        pending = null;
        fill(desired, price, i);
      }
    }
    if (position !== 0) barsIn += 1;
    const eq = mark(price);
    peak = Math.max(peak, eq);
    if (peak > 0) mdd = Math.max(mdd, ((peak - eq) / peak) * 100);
    curve.push(r2(eq));
  }

  const final = mark(closes[closes.length - 1]);
  const total = wins + losses;
  return {
    initialCapital: initial,
    finalCapital: r2(final),
    totalReturnPct: r2(((final - initial) / initial) * 100),
    buyHoldReturnPct: r2(((closes[closes.length - 1] - closes[0]) / closes[0]) * 100),
    totalTrades: total,
    wins,
    winRatePct: total > 0 ? r2((wins / total) * 100) : 0,
    profitFactor: gl > 0 ? r2(gw / gl) : gw > 0 ? 99.99 : 0,
    maxDrawdownPct: r2(mdd),
    exposurePct: r2((barsIn / closes.length) * 100),
    openPosition: position === 0 ? null : position === 1 ? "LONG" : "SHORT",
    equityCurve: curve,
    trades,
  };
}
