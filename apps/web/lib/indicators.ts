/**
 * اندیکاتورها سمت مرورگر، با همان تعریف TradingView و همان فرمول سرویس پایتون
 * (services/quant-engine/engine/indicators.py). فقط برای رسم و وضعیت لحظه‌ای؛
 * تصمیم معامله سمت سرور گرفته می‌شود.
 */
import type { Candle } from "./market";

type S = (number | null)[];

export function sma(x: number[], n: number): S {
  const out: S = new Array(x.length).fill(null);
  let sum = 0;
  for (let i = 0; i < x.length; i++) {
    sum += x[i];
    if (i >= n) sum -= x[i - n];
    if (i >= n - 1) out[i] = sum / n;
  }
  return out;
}

function ewm(x: S, alpha: number, n: number): S {
  const out: S = new Array(x.length).fill(null);
  let prev: number | null = null;
  let count = 0;
  for (let i = 0; i < x.length; i++) {
    const v = x[i];
    if (v === null || !Number.isFinite(v)) continue;
    prev = prev === null ? v : alpha * v + (1 - alpha) * prev;
    count++;
    if (count >= n) out[i] = prev;
  }
  return out;
}

export const ema = (x: S, n: number) => ewm(x, 2 / (n + 1), n);
export const rma = (x: S, n: number) => ewm(x, 1 / n, n);

export function rsi(c: number[], n = 14): S {
  const up: S = c.map((v, i) => (i === 0 ? null : Math.max(0, v - c[i - 1])));
  const dn: S = c.map((v, i) => (i === 0 ? null : Math.max(0, c[i - 1] - v)));
  const u = rma(up, n);
  const d = rma(dn, n);
  return u.map((a, i) => {
    const b = d[i];
    if (a === null || b === null) return null;
    if (b === 0) return a === 0 ? 50 : 100;
    return 100 - 100 / (1 + a / b);
  });
}

export function macd(c: number[], fast = 12, slow = 26, signal = 9) {
  const f = ema(c, fast);
  const s = ema(c, slow);
  const line: S = f.map((v, i) => (v === null || s[i] === null ? null : v - (s[i] as number)));
  const sig = ema(line, signal);
  const hist: S = line.map((v, i) => (v === null || sig[i] === null ? null : v - (sig[i] as number)));
  return { line, signal: sig, hist };
}

export function bollinger(c: number[], n = 20, mult = 2) {
  const basis = sma(c, n);
  const upper: S = [];
  const lower: S = [];
  for (let i = 0; i < c.length; i++) {
    const b = basis[i];
    if (b === null) {
      upper.push(null);
      lower.push(null);
      continue;
    }
    let v = 0;
    for (let k = i - n + 1; k <= i; k++) v += (c[k] - b) ** 2;
    const sd = Math.sqrt(v / n); // انحراف معیار جامعه، مثل ta.stdev
    upper.push(b + mult * sd);
    lower.push(b - mult * sd);
  }
  return { basis, upper, lower };
}

const mid = (h: number[], l: number[], n: number): S =>
  h.map((_, i) => {
    if (i < n - 1) return null;
    let hi = -Infinity;
    let lo = Infinity;
    for (let k = i - n + 1; k <= i; k++) {
      hi = Math.max(hi, h[k]);
      lo = Math.min(lo, l[k]);
    }
    return (hi + lo) / 2;
  });

/** ایچیموکو ۹/۲۶/۵۲/۲۶. spanA/spanB با جابه‌جایی displacement−1 به جلو، مثل TradingView. */
export function ichimoku(candles: Candle[], conv = 9, base = 26, spanB = 52, disp = 26) {
  const h = candles.map((c) => c.h);
  const l = candles.map((c) => c.l);
  const tenkan = mid(h, l, conv);
  const kijun = mid(h, l, base);
  const leadA: S = tenkan.map((t, i) => (t === null || kijun[i] === null ? null : (t + (kijun[i] as number)) / 2));
  const leadB = mid(h, l, spanB);
  // ابر تا disp−1 کندل جلوتر از آخرین کندل هم رسم می‌شود
  return { tenkan, kijun, leadA, leadB, shift: disp - 1 };
}

export function atr(candles: Candle[], n = 14): S {
  const tr: S = candles.map((c, i) =>
    i === 0 ? c.h - c.l : Math.max(c.h - c.l, Math.abs(c.h - candles[i - 1].c), Math.abs(c.l - candles[i - 1].c)),
  );
  return rma(tr, n);
}

export interface IndicatorStates {
  rsi: number | null;
  rsiState: "overbought" | "oversold" | "neutral";
  macd: "bullish" | "bearish" | null;
  bollinger: "above_upper" | "below_lower" | "inside" | null;
  ichimoku: "above_cloud" | "below_cloud" | "in_cloud" | null;
  smaTrend: "up" | "down" | "mixed" | null;
}

export function states(candles: Candle[]): IndicatorStates {
  const c = candles.map((x) => x.c);
  const i = c.length - 1;
  const last = c[i];
  const r = rsi(c)[i];
  const m = macd(c).hist[i];
  const bb = bollinger(c);
  const ic = ichimoku(candles);
  const a = ic.leadA[i - ic.shift] ?? null;
  const b = ic.leadB[i - ic.shift] ?? null;
  const s50 = sma(c, 50)[i];
  const s200 = sma(c, 200)[i];
  return {
    rsi: r,
    rsiState: r === null ? "neutral" : r >= 70 ? "overbought" : r <= 30 ? "oversold" : "neutral",
    macd: m === null ? null : m > 0 ? "bullish" : "bearish",
    bollinger: bb.upper[i] === null ? null : last > (bb.upper[i] as number) ? "above_upper" : last < (bb.lower[i] as number) ? "below_lower" : "inside",
    ichimoku: a === null || b === null ? null : last > Math.max(a, b) ? "above_cloud" : last < Math.min(a, b) ? "below_cloud" : "in_cloud",
    smaTrend: s50 === null || s200 === null ? null : last > s50 && s50 > s200 ? "up" : last < s50 && s50 < s200 ? "down" : "mixed",
  };
}

export const STATE_FA: Record<string, string> = {
  overbought: "اشباع خرید",
  oversold: "اشباع فروش",
  neutral: "خنثی",
  bullish: "صعودی",
  bearish: "نزولی",
  above_upper: "بالای باند",
  below_lower: "زیر باند",
  inside: "داخل باند",
  above_cloud: "بالای ابر",
  below_cloud: "زیر ابر",
  in_cloud: "داخل ابر",
  up: "صعودی",
  down: "نزولی",
  mixed: "نامشخص",
  warming_up: "—",
};
