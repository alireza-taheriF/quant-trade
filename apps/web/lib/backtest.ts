export interface BacktestReport {
  initialCapital: number;
  finalCapital: number;
  totalReturnPct: number;
  totalTrades: number;
  winRatePct: number;
  profitFactor: number;
  maxDrawdownPct: number;
  closes: number[];
}

/**
 * همان حلقه بک‌تست موتور پایتون (فقط لانگ)، برای دکمه آنی استودیو.
 * سفارش در کندل بعد از سیگنال پر می‌شود (بدون نگاه به آینده) و افت سرمایه
 * روی ارزش لحظه‌ای پوزیشن باز حساب می‌شود.
 */
export function runBacktest(
  closes: number[],
  scores: number[],
  initialCapital = 10000,
  entryThreshold = 60,
  exitThreshold = 45,
  feeRate = 0.0005
): BacktestReport {
  if (closes.length !== scores.length || closes.length < 5) {
    throw new Error("Closes and scores must have equal length >= 5.");
  }

  let capital = initialCapital;
  let inPosition = false;
  let entryPrice = 0;
  let wins = 0;
  let losses = 0;
  let grossWins = 0;
  let grossLosses = 0;
  let peak = initialCapital;
  let maxDrawdown = 0;
  let pending: "ENTER" | "EXIT" | null = null;

  const mark = (price: number) =>
    inPosition ? capital * (1 + (price - entryPrice) / entryPrice) : capital;

  for (let i = 0; i < closes.length; i += 1) {
    const price = closes[i];
    const score = scores[i];

    if (pending === "ENTER" && !inPosition) {
      inPosition = true;
      entryPrice = price;
    } else if (pending === "EXIT" && inPosition) {
      const pnlPct = (price - entryPrice) / entryPrice;
      const netPnl = capital * pnlPct - capital * feeRate * 2;
      capital += netPnl;
      inPosition = false;
      if (netPnl > 0) {
        wins += 1;
        grossWins += netPnl;
      } else {
        losses += 1;
        grossLosses += Math.abs(netPnl);
      }
    }
    pending = null;

    if (!inPosition && score >= entryThreshold) pending = "ENTER";
    else if (inPosition && score <= exitThreshold) pending = "EXIT";

    const equity = mark(price);
    peak = Math.max(peak, equity);
    if (peak > 0) maxDrawdown = Math.max(maxDrawdown, ((peak - equity) / peak) * 100);
  }

  const finalEquity = mark(closes[closes.length - 1]);
  const totalTrades = wins + losses;
  const profitFactor =
    grossLosses > 0 ? grossWins / grossLosses : grossWins > 0 ? 99.99 : 0;

  return {
    initialCapital,
    finalCapital: round2(finalEquity),
    totalReturnPct: round2(((finalEquity - initialCapital) / initialCapital) * 100),
    totalTrades,
    winRatePct: totalTrades > 0 ? round2((wins / totalTrades) * 100) : 0,
    profitFactor: round2(profitFactor),
    maxDrawdownPct: round2(maxDrawdown),
    closes,
  };
}

export function backtestFromScore(symbol: string, totalScore: number): BacktestReport {
  const closes: number[] = [];
  const scores: number[] = [];
  let price = 100;
  // Center follows the live score, but the wave still crosses the 60/45 entry and exit lines.
  for (let i = 0; i < 36; i += 1) {
    const wave = Math.sin((i + symbol.length) / 2.2) * 28;
    const score = clamp(50 + (totalScore - 50) * 0.35 + wave);
    price *= 1 + (score - 58) / 650 + Math.sin((i + 3) / 1.7) * 0.012;
    closes.push(round4(price));
    scores.push(round2(score));
  }
  return runBacktest(closes, scores);
}

function clamp(value: number): number {
  return Math.max(0, Math.min(100, value));
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

function round4(n: number): number {
  return Math.round(n * 10000) / 10000;
}
