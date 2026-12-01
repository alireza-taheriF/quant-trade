/**
 * همگام‌سازی دفتر معاملات (trades_ledger) با پر شدن‌های واقعی صرافی.
 *
 * مسئله (بند ۳ RFC): کاربر ممکن است پوزیشن ربات را دستی در صرافی ببندد، پوزیشن
 * لیکوئید شود، یا خودش روی همان نماد معامله دستی باز کند. HWM باید روی PnL
 * واقعی حساب شود، نه روی تصور ربات.
 *
 * قواعد:
 * ۱. هر سفارشی که ربات می‌فرستد clientOrderId با پیشوند BOT_PREFIX دارد.
 * ۲. منبع حقیقت، fillهای صرافی است (fetchMyTrades)، نه قیمت سیگنال.
 * ۳. fillی که پوزیشن ربات را کم می‌کند، چه از ربات چه دستی چه لیکوئید، PnL محقق
 *    همان پوزیشن است و در HWM می‌آید. بستن دستی راهی برای فرار از کارمزد نیست و
 *    زیان آن هم به نفع کاربر در HWM حساب می‌شود.
 * ۴. اگر مقدار پوزیشن روی صرافی از سهم ربات بیشتر باشد (کاربر دستی اضافه کرده)،
 *    تفکیک قطعی ممکن نیست: conflict=true و اشتراک باید PAUSED شود. راه‌حل اصلی
 *    این است که کپی‌ترید فقط روی Sub-Account اختصاصی اجرا شود.
 * ۵. واریز/برداشت روی صرافی اصلاً وارد این محاسبه نمی‌شود، چون HWM روی PnL
 *    تجمعی است نه موجودی.
 */
export const BOT_PREFIX = "qt-";

export interface LedgerPosition {
  side: "LONG" | "SHORT";
  qty: number; // مقدار باز طبق دفتر
  entryPrice: number;
}

export interface Fill {
  id: string;
  side: "buy" | "sell";
  amount: number;
  price: number;
  feeUsdt: number;
  clientOrderId?: string;
  /** برخی صرافی‌ها لیکوئید را در info مشخص می‌کنند؛ لایه adapter این را پر می‌کند. */
  isLiquidation?: boolean;
}

export type CloseSource = "BOT" | "MANUAL" | "LIQUIDATION";

export interface ReconcileResult {
  closedQty: number;
  remainingQty: number;
  realizedNetPnlUsdt: number;
  sources: CloseSource[];
  conflict: boolean;
  /** مقدار ناهمخوان بین دفتر و صرافی که با fillها توضیح داده نشد */
  unexplainedQty: number;
}

const EPS = 1e-9;

export function reconcilePosition(
  pos: LedgerPosition,
  fillsSinceLastSync: Fill[],
  exchangeOpenQty: number
): ReconcileResult {
  const reducingSide = pos.side === "LONG" ? "sell" : "buy";
  const dir = pos.side === "LONG" ? 1 : -1;
  let remaining = pos.qty;
  let pnl = 0;
  const sources = new Set<CloseSource>();

  for (const f of fillsSinceLastSync) {
    if (f.side !== reducingSide || remaining <= EPS) continue;
    const q = Math.min(f.amount, remaining);
    pnl += dir * (f.price - pos.entryPrice) * q - f.feeUsdt * (q / f.amount);
    remaining -= q;
    sources.add(f.isLiquidation ? "LIQUIDATION" : f.clientOrderId?.startsWith(BOT_PREFIX) ? "BOT" : "MANUAL");
  }

  const exchangeQty = Math.abs(exchangeOpenQty);
  const conflict = exchangeQty > remaining + EPS;
  const unexplained = conflict ? 0 : Math.max(0, remaining - exchangeQty);

  return {
    closedQty: round8(pos.qty - remaining),
    remainingQty: round8(remaining),
    realizedNetPnlUsdt: Math.round(pnl * 1e6) / 1e6,
    sources: [...sources],
    conflict,
    unexplainedQty: round8(unexplained),
  };
}

const round8 = (n: number) => Math.round(n * 1e8) / 1e8;
