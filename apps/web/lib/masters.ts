/**
 * تریدرهای مرجع نمونه. در محصول، این داده از master_profiles و trades_ledger
 * (همگام‌شده با fillهای واقعی صرافی با کلید فقط‌خواندنی) می‌آید.
 * آمار هر تریدر از منحنی سرمایه خودش حساب می‌شود، نه عدد دستی.
 */
import { hashSeed, rng } from "./market";

export type ExchangeId = "COINEX" | "BINGX" | "TOOBIT" | "LBANK";

export const EXCHANGES: Record<ExchangeId, { name: string; fa: string; color: string; subAccount: boolean; futures: boolean; note: string }> = {
  COINEX: { name: "CoinEx", fa: "کوینکس", color: "#16c2a3", subAccount: true, futures: true, note: "ساب‌اکانت و API با محدودیت IP" },
  BINGX: { name: "BingX", fa: "بینگ‌ایکس", color: "#2a6cff", subAccount: true, futures: true, note: "فیوچرز دائمی USDT-M و ساب‌اکانت" },
  TOOBIT: { name: "Toobit", fa: "توبیت", color: "#f5a524", subAccount: true, futures: true, note: "فیوچرز USDT-M" },
  LBANK: { name: "LBank", fa: "ال‌بانک", color: "#7c5cff", subAccount: true, futures: true, note: "اسپات و فیوچرز" },
};

export interface MasterTrade {
  symbol: string;
  side: "LONG" | "SHORT";
  leverage: number;
  pnlPct: number;
  daysAgo: number;
  holdHours: number;
}

export interface Master {
  id: string;
  handle: string;
  name: string;
  bio: string;
  style: string[];
  exchange: ExchangeId;
  market: "FUTURES" | "SPOT";
  avgLeverage: number;
  maxLeverage: number;
  joinedDays: number;
  followers: number;
  maxFollowers: number;
  aumUsd: number;
  minCopyUsd: number;
  hue: number;
  equity: number[];
  trades: MasterTrade[];
  stats: MasterStats;
}

export interface MasterStats {
  roi30: number;
  roi90: number;
  roi180: number;
  maxDrawdown: number;
  winRate: number;
  profitFactor: number;
  sharpe: number;
  tradesCount: number;
  avgHoldHours: number;
  riskScore: number;
  followerPnlUsd: number;
}

const SEEDS: Array<Omit<Master, "equity" | "trades" | "stats"> & { mu: number; sigma: number; tradeRate: number }> = [
  { id: "arya-swing", handle: "AryaSwing", name: "آریا سوئینگ", bio: "نوسان‌گیری ۱ تا ۳ روزه روی ۱۰ کوین بزرگ، فقط با حد ضرر ثابت ۲٪ حساب.", style: ["سوئینگ", "کوین‌های بزرگ", "ریسک کم"], exchange: "COINEX", market: "FUTURES", avgLeverage: 3, maxLeverage: 5, joinedDays: 640, followers: 412, maxFollowers: 500, aumUsd: 386000, minCopyUsd: 100, hue: 168, mu: 0.0021, sigma: 0.012, tradeRate: 0.7 },
  { id: "nima-scalp", handle: "NimaScalp", name: "نیما اسکلپ", bio: "اسکلپ درون‌روز روی BTC و ETH با تکیه بر دیتای فاندینگ و OI.", style: ["اسکلپ", "BTC/ETH", "پرمعامله"], exchange: "BINGX", market: "FUTURES", avgLeverage: 8, maxLeverage: 15, joinedDays: 410, followers: 268, maxFollowers: 300, aumUsd: 151000, minCopyUsd: 200, hue: 210, mu: 0.0032, sigma: 0.022, tradeRate: 3.2 },
  { id: "sara-macro", handle: "SaraMacro", name: "سارا ماکرو", bio: "پوزیشن‌های چندهفته‌ای بر اساس چرخه نقدینگی و آنلاک توکن‌ها.", style: ["ماکرو", "بلندمدت", "اسپات"], exchange: "COINEX", market: "SPOT", avgLeverage: 1, maxLeverage: 1, joinedDays: 820, followers: 731, maxFollowers: 1000, aumUsd: 912000, minCopyUsd: 50, hue: 280, mu: 0.0016, sigma: 0.011, tradeRate: 0.25 },
  { id: "kian-breakout", handle: "KianBreakout", name: "کیان بریک‌اوت", bio: "شکست مقاومت با حجم روی آلت‌کوین‌های میان‌رده؛ هدف R/R حداقل ۱ به ۲.", style: ["بریک‌اوت", "آلت‌کوین", "ریسک متوسط"], exchange: "TOOBIT", market: "FUTURES", avgLeverage: 5, maxLeverage: 10, joinedDays: 300, followers: 189, maxFollowers: 300, aumUsd: 97000, minCopyUsd: 100, hue: 32, mu: 0.0036, sigma: 0.028, tradeRate: 1.1 },
  { id: "hamed-grid", handle: "HamedGrid", name: "حامد گرید", bio: "خرید پله‌ای در کف‌های رنج و فروش در سقف؛ بدون اهرم.", style: ["رنج", "اسپات", "کم‌نوسان"], exchange: "LBANK", market: "SPOT", avgLeverage: 1, maxLeverage: 1, joinedDays: 520, followers: 344, maxFollowers: 600, aumUsd: 233000, minCopyUsd: 50, hue: 140, mu: 0.0011, sigma: 0.0065, tradeRate: 1.6 },
  { id: "mina-trend", handle: "MinaTrend", name: "مینا ترند", bio: "دنبال‌کردن روند ۴ ساعته با خروج پله‌ای در سه هدف.", style: ["روند", "۴ ساعته", "حد سود پله‌ای"], exchange: "BINGX", market: "FUTURES", avgLeverage: 4, maxLeverage: 8, joinedDays: 455, followers: 502, maxFollowers: 600, aumUsd: 428000, minCopyUsd: 100, hue: 330, mu: 0.0026, sigma: 0.017, tradeRate: 0.9 },
  { id: "reza-contra", handle: "RezaContra", name: "رضا کانترا", bio: "معامله خلاف جمع در ترس و طمع شدید؛ پوزیشن کم ولی دقیق.", style: ["کانتررین", "سنتیمنت", "کم‌معامله"], exchange: "COINEX", market: "FUTURES", avgLeverage: 3, maxLeverage: 6, joinedDays: 260, followers: 121, maxFollowers: 250, aumUsd: 64000, minCopyUsd: 100, hue: 0, mu: 0.0019, sigma: 0.016, tradeRate: 0.35 },
  { id: "parisa-defi", handle: "ParisaDeFi", name: "پریسا دیفای", bio: "سبد دیفای و هوش مصنوعی با بازتنظیم هفتگی؛ ورود بر اساس جریان VC.", style: ["دیفای", "AI", "سبد"], exchange: "LBANK", market: "SPOT", avgLeverage: 1, maxLeverage: 1, joinedDays: 380, followers: 263, maxFollowers: 500, aumUsd: 176000, minCopyUsd: 50, hue: 190, mu: 0.0024, sigma: 0.021, tradeRate: 0.4 },
];

const COIN_POOL = ["BTC", "ETH", "SOL", "XRP", "BNB", "DOGE", "SUI", "AVAX", "LINK", "TON", "ARB", "OP", "INJ", "TIA", "SEI", "APT", "NEAR", "WIF", "PEPE", "ENA", "HYPE", "TAO", "RENDER", "FET", "PENDLE", "AAVE"];

function compute(equity: number[], trades: MasterTrade[], followers: number, aum: number): MasterStats {
  const last = equity[equity.length - 1];
  const at = (d: number) => equity[Math.max(0, equity.length - 1 - d)];
  let peak = equity[0];
  let mdd = 0;
  const rets: number[] = [];
  equity.forEach((v, i) => {
    peak = Math.max(peak, v);
    mdd = Math.max(mdd, (peak - v) / peak);
    if (i > 0) rets.push(v / equity[i - 1] - 1);
  });
  const mean = rets.reduce((a, b) => a + b, 0) / rets.length;
  const sd = Math.sqrt(rets.reduce((a, b) => a + (b - mean) ** 2, 0) / rets.length);
  const wins = trades.filter((t) => t.pnlPct > 0);
  const gw = wins.reduce((a, t) => a + t.pnlPct, 0);
  const gl = trades.filter((t) => t.pnlPct <= 0).reduce((a, t) => a + Math.abs(t.pnlPct), 0);
  const avgLev = trades.reduce((a, t) => a + t.leverage, 0) / Math.max(1, trades.length);
  const roi90 = (last / at(90) - 1) * 100;
  const risk = Math.min(5, Math.max(1, Math.round(mdd * 100 / 6 + avgLev / 4)));
  return {
    roi30: (last / at(30) - 1) * 100,
    roi90,
    roi180: (last / equity[0] - 1) * 100,
    maxDrawdown: mdd * 100,
    winRate: (wins.length / Math.max(1, trades.length)) * 100,
    profitFactor: gl > 0 ? gw / gl : 99.99,
    sharpe: sd > 0 ? (mean / sd) * Math.sqrt(365) : 0,
    tradesCount: trades.length,
    avgHoldHours: trades.reduce((a, t) => a + t.holdHours, 0) / Math.max(1, trades.length),
    riskScore: risk,
    followerPnlUsd: aum * (roi90 / 100) * 0.55,
  };
}

function build(seed: (typeof SEEDS)[number]): Master {
  const r = rng(hashSeed(seed.id));
  const g = () => Math.sqrt(-2 * Math.log(Math.max(1e-12, r()))) * Math.cos(2 * Math.PI * r());
  const equity: number[] = [100];
  for (let d = 1; d < 181; d += 1) {
    const shock = r() < 0.03 ? -Math.abs(g()) * seed.sigma * 2.5 : 0;
    equity.push(Math.max(20, equity[d - 1] * (1 + seed.mu + g() * seed.sigma + shock)));
  }
  const trades: MasterTrade[] = [];
  const count = Math.round(seed.tradeRate * 180);
  const winBias = 0.5 + seed.mu * 40;
  for (let i = 0; i < count; i += 1) {
    const win = r() < winBias;
    const lev = seed.market === "SPOT" ? 1 : Math.max(1, Math.min(seed.maxLeverage, Math.round(seed.avgLeverage + g() * 1.5)));
    const mag = (seed.sigma * 100) * (0.6 + r() * 1.6) * (seed.market === "SPOT" ? 2.5 : 1) * Math.sqrt(lev);
    trades.push({
      symbol: COIN_POOL[Math.floor(r() * (seed.style.includes("BTC/ETH") ? 2 : COIN_POOL.length))],
      side: seed.market === "SPOT" ? "LONG" : r() < 0.62 ? "LONG" : "SHORT",
      leverage: lev,
      pnlPct: Math.round((win ? mag : -mag * 0.7) * 100) / 100,
      daysAgo: Math.floor((i / count) * 180),
      holdHours: Math.max(0.2, (24 / seed.tradeRate) * (0.2 + r() * 0.9)),
    });
  }
  return { ...seed, equity, trades, stats: compute(equity, trades, seed.followers, seed.aumUsd) };
}

let memo: Master[] | null = null;
export function getMasters(): Master[] {
  if (!memo) memo = SEEDS.map(build);
  return memo;
}

export function getMaster(id: string): Master | undefined {
  return getMasters().find((m) => m.id === id);
}

export const RISK_LABEL = ["", "خیلی کم", "کم", "متوسط", "زیاد", "خیلی زیاد"];
