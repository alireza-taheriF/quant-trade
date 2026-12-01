/**
 * نرخ برد واقعی سیگنال‌ها: سهم سیگنال‌های واقعی مشابه (همان افق، جهت و بازه قدرت امتیاز)
 * در ۱۲ ماه اخیر که قبل از حد ضرر به حد سود ۱ رسیدند. جدول از داده واقعی Binance با
 * services/backtest/export_winrate.py ساخته می‌شود؛ همان فایلی که موتور پایتون می‌خواند.
 */
import table from "./winrate.json";
import type { Direction, Horizon } from "./engine";

interface Bin {
  side: "LONG" | "SHORT";
  min_strength: number;
  max_strength: number;
  n: number;
  win_rate: number | null;
}

export const WINRATE_WINDOW = table.window as [string, string];
export const WINRATE_OVERALL = table.horizons as unknown as Record<Horizon, { overall: { win_rate: number; n: number } }>;

export function measuredWinRate(horizon: Horizon, direction: Direction, totalScore: number): { rate: number | null; n: number } {
  if (direction === "NEUTRAL") return { rate: null, n: 0 };
  const h = (table.horizons as unknown as Record<string, { bins: Bin[] }>)[horizon];
  const strength = direction === "LONG" ? totalScore : 100 - totalScore;
  const b = h?.bins.find(
    (x) => x.side === direction && strength >= x.min_strength && (strength < x.max_strength || x.max_strength >= 100)
  );
  return b && b.win_rate !== null ? { rate: b.win_rate, n: b.n } : { rate: null, n: 0 };
}

/** رنگ عدد: بالاتر از ۵۵ خوب، نزدیک ۵۰ (شانس) خنثی، زیر ۵۰ بدتر از شانس */
export function winRateTone(rate: number | null): "long" | "muted" | "short" {
  if (rate === null) return "muted";
  return rate >= 55 ? "long" : rate < 50 ? "short" : "muted";
}
