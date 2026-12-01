/**
 * تاریخچه بازار برای بک‌تست، نمودار و نرخ برد تاریخی.
 *
 * تا وقتی پایپ‌لاین کندل (TimescaleDB) به وب وصل نشده، تاریخچه هر کوین با یک
 * مولد قطعی (seed = نماد) ساخته می‌شود که به قیمت فعلی ختم می‌شود. امتیاز هر
 * فاکتور در هر کندل فقط از داده‌های همان کندل و قبل از آن ساخته می‌شود؛ پس بک‌تست
 * روی این سری نگاه به آینده ندارد، ولی نتیجه‌اش عملکرد واقعی بازار نیست.
 */
import {
  DEFAULT_WEIGHTS,
  FACTOR_KEYS,
  clamp,
  compositeScore,
  computeNewsScore,
  contrarianSentiment,
  runBacktest,
  shrunkWinRate,
  type FactorScores,
  type Horizon,
  type NewsItem,
  type Weights,
} from "./engine";

export interface Candle {
  t: number;
  o: number;
  h: number;
  l: number;
  c: number;
}

export interface History {
  horizon: Horizon;
  barHours: number;
  candles: Candle[];
  factors: FactorScores[];
}

export const HORIZON_META: Record<Horizon, { label: string; bars: number; barHours: number; tf: string; span: string }> = {
  SHORT_TERM: { label: "نوسان‌گیری کوتاه‌مدت", bars: 540, barHours: 4, tf: "۴ ساعته", span: "۹۰ روز" },
  LONG_TERM: { label: "سرمایه‌گذاری بلندمدت", bars: 365, barHours: 24, tf: "روزانه", span: "۳۶۵ روز" },
};

export function hashSeed(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i += 1) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function gauss(r: () => number): number {
  const u = Math.max(1e-12, r());
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * r());
}

function ema(values: number[], period: number): number[] {
  const k = 2 / (period + 1);
  const out: number[] = [];
  values.forEach((v, i) => out.push(i === 0 ? v : v * k + out[i - 1] * (1 - k)));
  return out;
}

function rsi(closes: number[], period = 14): number[] {
  const out: number[] = [50];
  let ag = 0;
  let al = 0;
  for (let i = 1; i < closes.length; i += 1) {
    const d = closes[i] - closes[i - 1];
    const g = Math.max(0, d);
    const l = Math.max(0, -d);
    if (i <= period) {
      ag += g / period;
      al += l / period;
    } else {
      ag = (ag * (period - 1) + g) / period;
      al = (al * (period - 1) + l) / period;
    }
    out.push(al === 0 ? 100 : 100 - 100 / (1 + ag / al));
  }
  return out;
}

const cache = new Map<string, History>();
let marketFg: number[] | null = null;

/** سری ترس و طمع کل بازار (روی یک سری مرجع)، طول کافی برای هر دو افق. */
function marketFearGreed(len: number): number[] {
  if (marketFg && marketFg.length >= len) return marketFg.slice(marketFg.length - len);
  const r = rng(hashSeed("MARKET-FG"));
  const out: number[] = [];
  let x = 0;
  for (let i = 0; i < Math.max(len, 600); i += 1) {
    x = 0.97 * x + gauss(r) * 0.22;
    out.push(clamp(50 + 45 * Math.tanh(x)));
  }
  marketFg = out;
  return out.slice(out.length - len);
}

export function buildHistory(symbol: string, price: number, atr: number, fundamental: number, horizon: Horizon): History {
  const key = `${symbol}:${horizon}:${price}:${atr}`;
  const hit = cache.get(key);
  if (hit) return hit;

  const meta = HORIZON_META[horizon];
  const n = meta.bars;
  const r = rng(hashSeed(`${symbol}:${horizon}`));
  const dailyVol = clamp(atr / price, 0.005, 0.25);
  const vol = dailyVol * Math.sqrt(meta.barHours / 24);

  // رویدادهای خبری: کمی جلوتر از حرکت قیمت اثر می‌گذارند (همان چیزی که فاکتور اخبار می‌سنجد).
  const events: { i: number; s: number; imp: number }[] = [];
  const rets: number[] = [];
  let drift = 0;
  let regimeLeft = 0;
  let impulse = 0;
  for (let i = 0; i < n; i += 1) {
    if (regimeLeft <= 0) {
      drift = gauss(r) * vol * 0.08;
      regimeLeft = 25 + Math.floor(r() * 70);
    }
    regimeLeft -= 1;
    if (r() < (horizon === "SHORT_TERM" ? 0.035 : 0.06)) {
      const s = clamp(gauss(r) * 0.55 + Math.sign(drift) * 0.15, -1, 1);
      const imp = 0.3 + r() * 0.7;
      events.push({ i, s, imp });
      impulse += s * imp * vol * 0.4;
    }
    impulse *= 0.8;
    rets.push(drift + impulse + gauss(r) * vol);
  }

  // قیمت‌ها را طوری می‌سازیم که آخرین بسته شدن دقیقاً قیمت فعلی باشد.
  const logs: number[] = [];
  let acc = 0;
  for (const x of rets) {
    acc += x;
    logs.push(acc);
  }
  const shift = Math.log(price) - logs[n - 1];
  const closes = logs.map((l) => Math.exp(l + shift));
  const now = Date.now();
  const barMs = meta.barHours * 3600_000;
  const end = Math.floor(now / barMs) * barMs;
  const candles: Candle[] = closes.map((c, i) => {
    const o = i === 0 ? c / Math.exp(rets[0]) : closes[i - 1];
    const wick = () => Math.abs(gauss(r)) * vol * 0.45;
    return {
      t: end - (n - 1 - i) * barMs,
      o,
      c,
      h: Math.max(o, c) * (1 + wick()),
      l: Math.min(o, c) * (1 - wick()),
    };
  });

  const e20 = ema(closes, 20);
  const e50 = ema(closes, 50);
  const e26 = ema(closes, 26);
  const macd = ema(closes, 12).map((v, i) => v - e26[i]);
  const signal = ema(macd, 9);
  const rs = rsi(closes);
  const fg = marketFearGreed(n);

  const factors: FactorScores[] = closes.map((c, i) => {
    const trend = Math.tanh((e20[i] - e50[i]) / (c * vol * 2));
    const mom = (rs[i] - 50) / 50;
    const hist = Math.tanh((macd[i] - signal[i]) / (c * vol * 0.5));
    const technical = clamp(50 + 50 * (0.45 * trend + 0.3 * mom + 0.25 * hist));

    const back = Math.max(0, i - 10);
    const ret10 = Math.log(c / closes[back]);
    const crowd = Math.max(0, Math.tanh(ret10 / (vol * 6)) - 0.6); // فاندینگ داغ = ریسک لیکوئید لانگ‌ها
    const derivatives = clamp(50 + 38 * Math.tanh(ret10 / (vol * Math.sqrt(10))) - 45 * crowd + gauss(r) * 4);

    const windowH = horizon === "SHORT_TERM" ? 96 : 24 * 21;
    const items: NewsItem[] = [];
    for (const ev of events) {
      if (ev.i > i) break;
      const hoursAgo = (i - ev.i) * meta.barHours;
      if (hoursAgo <= windowH) items.push({ sentiment: ev.s, impact: ev.imp, hoursAgo });
    }
    const news = computeNewsScore(items, horizon);

    const fundamentalNow = clamp(fundamental + Math.sin(i / 60 + (hashSeed(symbol) % 7)) * 3);
    return {
      fundamental: fundamentalNow,
      technical,
      derivatives,
      news,
      sentiment: contrarianSentiment(fg[i]),
    };
  });

  const h: History = { horizon, barHours: meta.barHours, candles, factors };
  cache.set(key, h);
  return h;
}

export function scoreSeries(h: History, w: Weights): number[] {
  return h.factors.map((f) => compositeScore(f, w));
}

export interface TrackRecord {
  wins: number;
  trades: number;
  rawWinRate: number;
  /** نرخ برد منقبض‌شده بیزی: همان عددی که در «دقت واقعی» استفاده می‌شود */
  winRate: number;
}

const trackCache = new Map<string, TrackRecord>();

/** عملکرد استراتژی پیش‌فرض همان افق روی تاریخچه همان کوین. */
export function trackRecord(h: History, symbol: string, weights?: Weights): TrackRecord {
  const w = weights ?? DEFAULT_WEIGHTS[h.horizon];
  const key = `${symbol}:${h.horizon}:${h.candles[h.candles.length - 1].c}:${FACTOR_KEYS.map((k) => w[k]).join(",")}`;
  const hit = trackCache.get(key);
  if (hit) return hit;
  const rep = runBacktest(
    h.candles.map((c) => c.c),
    scoreSeries(h, w),
    { allowShort: h.horizon === "SHORT_TERM" }
  );
  const t: TrackRecord = {
    wins: rep.wins,
    trades: rep.totalTrades,
    rawWinRate: rep.winRatePct,
    winRate: shrunkWinRate(rep.wins, rep.totalTrades),
  };
  trackCache.set(key, t);
  return t;
}

export function atrFromCandles(c: Candle[], period = 14): number {
  const trs: number[] = [];
  for (let i = 1; i < c.length; i += 1) {
    trs.push(Math.max(c[i].h - c[i].l, Math.abs(c[i].h - c[i - 1].c), Math.abs(c[i].l - c[i - 1].c)));
  }
  const w = trs.slice(-period);
  return w.reduce((a, b) => a + b, 0) / Math.max(1, w.length);
}
