/**
 * صرافی شبیه‌ساز برای Paper Trading.
 *
 * همان سطح CCXT را پیاده می‌کند که executeGuardedOrder و runner صدا می‌زنند (ExchangeLike +
 * fetchBalance + cancelAllOrders)، پس مسیر کد Paper و لایو تا لحظه ارسال سفارش یکی است.
 *
 * مدل هزینه (پیش‌فرض، تأییدشده معمار): هر طرف کارمزد ۰٫۱٪ + لغزش ۰٫۰۵٪ = ۰٫۳٪ رفت‌وبرگشت.
 * - سفارش market خرید در ask × (1 + لغزش)، فروش در bid × (1 − لغزش) پر می‌شود.
 * - سفارش شرطی (stopLossPrice / takeProfitPrice) با tick() بررسی می‌شود. حد ضرر در بدترِ
 *   «قیمت ماشه» و «قیمت فعلی» پر می‌شود (گپ)، سپس لغزش. حد سود در قیمت ماشه یا بهتر.
 *   اگر یکی از دو سفارش شرطی همان نماد پر شود، دیگری لغو می‌شود (OCO).
 * - اسپات: شورت ممکن نیست؛ فروش بیشتر از موجودی رد می‌شود.
 * - فیوچرز: پوزیشن خالص هر نماد، مارجین = ارزش اسمی / اهرم، PnL در بستن به موجودی اضافه می‌شود.
 *
 * محدودیت آگاهانه: قیمت از تیکر عمومی خوانده می‌شود (نه دفتر سفارش)، پس اثر حجم سفارش روی قیمت
 * جز همان لغزش ثابت مدل نمی‌شود. پر شدن جزئی و تأخیر شبکه هم مدل نشده‌اند.
 */
import type { ExchangeLike } from "./exchange";

export interface Quote {
  bid?: number;
  ask?: number;
  last?: number;
}
export type PriceFeed = (symbol: string) => Promise<Quote>;

export interface PaperCosts {
  feeRate: number;
  slippageRate: number;
}
export const PAPER_COSTS: PaperCosts = { feeRate: 0.001, slippageRate: 0.0005 };

interface Holding {
  qty: number; // اسپات: مقدار دارایی پایه؛ فیوچرز: علامت‌دار (+لانگ، −شورت)
  entry: number;
  leverage: number;
}

interface Conditional {
  id: string;
  symbol: string;
  side: "buy" | "sell";
  amount: number;
  kind: "STOP" | "TAKE_PROFIT";
  trigger: number;
  reduceOnly: boolean;
  clientOrderId?: string;
}

export interface PaperFill {
  orderId: string;
  symbol: string;
  side: "buy" | "sell";
  amount: number;
  price: number;
  feeUsdt: number;
  kind: "MARKET" | "STOP" | "TAKE_PROFIT";
  clientOrderId?: string;
  at: number;
}

export interface PaperState {
  marketType: "SPOT" | "FUTURES";
  cashUsdt: number;
  holdings: Record<string, Holding>;
  conditionals: Conditional[];
  fills: PaperFill[];
  seq: number;
  leverage: Record<string, number>;
}

export function newPaperState(cashUsdt: number, marketType: "SPOT" | "FUTURES"): PaperState {
  return { marketType, cashUsdt, holdings: {}, conditionals: [], fills: [], seq: 0, leverage: {} };
}

export class PaperExchange implements ExchangeLike {
  has = { createOrderWithTakeProfitAndStopLoss: false };
  constructor(public state: PaperState, private feed: PriceFeed, private costs: PaperCosts = PAPER_COSTS, private now = () => Date.now()) {}

  async fetchTicker(symbol: string) {
    return this.feed(symbol);
  }

  async loadMarkets() {
    return {};
  }

  market(_symbol: string) {
    return { limits: { amount: { min: 0 }, cost: { min: 5 } }, contractSize: 1 };
  }

  amountToPrecision(_symbol: string, amount: number) {
    return (Math.floor(amount * 1e8) / 1e8).toFixed(8);
  }

  async setLeverage(leverage: number, symbol: string) {
    this.state.leverage[symbol] = leverage;
    return {};
  }

  private nextId() {
    this.state.seq += 1;
    return `paper-${this.state.seq}`;
  }

  private usedMargin(): number {
    if (this.state.marketType === "SPOT") return 0;
    return Object.values(this.state.holdings).reduce((s, h) => s + (Math.abs(h.qty) * h.entry) / h.leverage, 0);
  }

  async fetchBalance() {
    const free = this.state.cashUsdt - this.usedMargin();
    return { free: { USDT: free }, total: { USDT: this.state.cashUsdt }, used: { USDT: this.usedMargin() } };
  }

  async fetchPositions() {
    return Object.entries(this.state.holdings)
      .filter(([, h]) => Math.abs(h.qty) > 1e-12)
      .map(([symbol, h]) => ({ symbol, contracts: Math.abs(h.qty), side: h.qty > 0 ? "long" : "short", entryPrice: h.entry }));
  }

  async cancelAllOrders(symbol: string) {
    this.state.conditionals = this.state.conditionals.filter((c) => c.symbol !== symbol);
    return {};
  }

  async createOrder(symbol: string, type: string, side: "buy" | "sell", amount: number, _price?: number, params: Record<string, unknown> = {}) {
    if (type !== "market") throw new Error("PAPER_ONLY_MARKET_ORDERS");
    if (!(amount > 0)) throw new Error("PAPER_BAD_AMOUNT");
    const reduceOnly = params.reduceOnly === true || this.state.marketType === "SPOT";
    const clientOrderId = typeof params.clientOrderId === "string" ? params.clientOrderId : undefined;
    const sl = Number(params.stopLossPrice);
    const tp = Number(params.takeProfitPrice);
    if (sl > 0 || tp > 0) {
      const id = this.nextId();
      this.state.conditionals.push({ id, symbol, side, amount, kind: sl > 0 ? "STOP" : "TAKE_PROFIT", trigger: sl > 0 ? sl : tp, reduceOnly, clientOrderId });
      return { id, average: undefined, filled: 0 };
    }
    const q = await this.feed(symbol);
    const ref = side === "buy" ? q.ask ?? q.last : q.bid ?? q.last;
    if (!ref || !(ref > 0)) throw new Error("PAPER_NO_PRICE");
    const px = side === "buy" ? ref * (1 + this.costs.slippageRate) : ref * (1 - this.costs.slippageRate);
    const fill = this.applyFill(symbol, side, amount, px, "MARKET", clientOrderId);
    return { id: fill.orderId, average: fill.price, filled: fill.amount, fee: { cost: fill.feeUsdt, currency: "USDT" } };
  }

  private applyFill(symbol: string, side: "buy" | "sell", amount: number, price: number, kind: PaperFill["kind"], clientOrderId?: string): PaperFill {
    const fee = amount * price * this.costs.feeRate;
    const h = this.state.holdings[symbol] ?? { qty: 0, entry: 0, leverage: this.state.leverage[symbol] ?? 1 };
    if (this.state.marketType === "SPOT") {
      if (side === "buy") {
        const cost = amount * price + fee;
        if (cost > this.state.cashUsdt + 1e-9) throw new Error("PAPER_INSUFFICIENT_BALANCE");
        this.state.cashUsdt -= cost;
        h.entry = (h.entry * h.qty + price * amount) / (h.qty + amount);
        h.qty += amount;
      } else {
        if (amount > h.qty + 1e-9) throw new Error("PAPER_INSUFFICIENT_ASSET");
        this.state.cashUsdt += amount * price - fee;
        h.qty -= amount;
      }
    } else {
      const signed = side === "buy" ? amount : -amount;
      const opening = h.qty === 0 || Math.sign(h.qty) === Math.sign(signed);
      if (opening) {
        const lev = this.state.leverage[symbol] ?? h.leverage ?? 1;
        const needed = (amount * price) / lev + fee;
        if (needed > this.state.cashUsdt - this.usedMargin() + 1e-9) throw new Error("PAPER_INSUFFICIENT_MARGIN");
        h.entry = (h.entry * Math.abs(h.qty) + price * amount) / (Math.abs(h.qty) + amount);
        h.qty += signed;
        h.leverage = lev;
        this.state.cashUsdt -= fee;
      } else {
        const closing = Math.min(amount, Math.abs(h.qty));
        const dir = h.qty > 0 ? 1 : -1;
        this.state.cashUsdt += dir * (price - h.entry) * closing - fee;
        h.qty += dir > 0 ? -closing : closing;
      }
    }
    if (Math.abs(h.qty) < 1e-12) {
      delete this.state.holdings[symbol];
      this.state.conditionals = this.state.conditionals.filter((c) => c.symbol !== symbol); // OCO: باقی‌مانده لغو
    } else {
      this.state.holdings[symbol] = h;
    }
    const fill: PaperFill = { orderId: this.nextId(), symbol, side, amount, price, feeUsdt: fee, kind, clientOrderId, at: this.now() };
    this.state.fills.push(fill);
    if (this.state.fills.length > 500) this.state.fills.splice(0, this.state.fills.length - 500);
    return fill;
  }

  /** سفارش‌های شرطی را با قیمت فعلی بررسی می‌کند و پرشده‌ها را برمی‌گرداند. */
  async tick(): Promise<PaperFill[]> {
    const out: PaperFill[] = [];
    const symbols = [...new Set(this.state.conditionals.map((c) => c.symbol))];
    for (const symbol of symbols) {
      const q = await this.feed(symbol);
      const last = q.last ?? (q.bid && q.ask ? (q.bid + q.ask) / 2 : undefined);
      if (!last) continue;
      for (const c of this.state.conditionals.filter((x) => x.symbol === symbol)) {
        if (!this.state.conditionals.includes(c)) continue; // OCO قبلی لغوش کرده
        const sellSide = c.side === "sell";
        const hit = c.kind === "STOP" ? (sellSide ? last <= c.trigger : last >= c.trigger) : sellSide ? last >= c.trigger : last <= c.trigger;
        if (!hit) continue;
        // حد ضرر: بدترِ ماشه و قیمت فعلی؛ حد سود: ماشه (سفارش محافظه‌کارانه، بهبود قیمت لحاظ نمی‌شود)
        const base = c.kind === "STOP" ? (sellSide ? Math.min(c.trigger, last) : Math.max(c.trigger, last)) : c.trigger;
        const px = sellSide ? base * (1 - this.costs.slippageRate) : base * (1 + this.costs.slippageRate);
        const h = this.state.holdings[symbol];
        const qty = Math.min(c.amount, Math.abs(h?.qty ?? 0));
        this.state.conditionals = this.state.conditionals.filter((x) => x.id !== c.id);
        if (qty <= 0) continue;
        out.push(this.applyFill(symbol, c.side, qty, px, c.kind, c.clientOrderId));
      }
    }
    return out;
  }
}
