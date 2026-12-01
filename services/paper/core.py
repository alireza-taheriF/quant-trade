"""معامله کاغذی روزانه ربات روند BTC/ETH: منطق خالص، بدون شبکه.

زمان‌بندی (همان بک‌تست):
- تصمیم روز D در 00:00 UTC فقط با قیمت‌های بسته‌شده تا همان لحظه.
- اجرا با قیمت 04:00 UTC همان روز؛ سود و زیان تا 04:00 روز بعد حساب می‌شود.
- کارمزد taker + لغزش روی گردش سبد (۰٫۱٪ برای هر ۱ دلار جابه‌جاشده)؛ فاندینگ فقط روی بخش
  اهرمی لانگ پرداخت می‌شود و شورت‌ها هیچ فاندینگی دریافت نمی‌کنند (محافظه‌کارانه).

منحنی سرمایه همیشه از روی دفتر (ledger.csv) بازسازی می‌شود، پس یک ردیف تصمیم یک‌بار نوشته‌شده
هیچ‌وقت با نتیجه بعدی دوباره تفسیر نمی‌شود.
"""
from __future__ import annotations

import math
import sys
from dataclasses import dataclass
from datetime import date, timedelta
from pathlib import Path
from typing import Sequence

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "quant-engine"))
from engine.trend import LOOKBACKS, trend_signal, trend_weights_history  # noqa: E402

COST = 0.001  # کارمزد ۰٫۰۵٪ + لغزش ۰٫۰۵٪، هر طرف
FUNDING_PER_DAY = 0.0003  # ۰٫۰۱٪ هر ۸ ساعت
INITIAL = 10_000.0
MIN_HISTORY = max(LOOKBACKS) + 5


@dataclass
class Decision:
    btc_w: float
    eth_w: float
    btc_signal: float
    eth_signal: float
    vol_scale: float


def decide(btc_closes: Sequence[float], eth_closes: Sequence[float]) -> Decision:
    """وزن امروز از قیمت‌های 00:00 تا امروز (آخرین عنصر = قیمت 00:00 همین روز)."""
    if len(btc_closes) != len(eth_closes):
        raise ValueError("btc and eth closes must be aligned")
    if len(btc_closes) < MIN_HISTORY:
        raise ValueError(f"need at least {MIN_HISTORY} daily closes, got {len(btc_closes)}")
    if min(min(btc_closes), min(eth_closes)) <= 0:
        raise ValueError("non-positive price")
    w = trend_weights_history(btc_closes, eth_closes)[-1]
    sb, se = float(trend_signal(btc_closes)[-1]), float(trend_signal(eth_closes)[-1])
    base = (abs(sb) + abs(se)) / 2
    gross = abs(w[0]) + abs(w[1])
    return Decision(round(float(w[0]), 6), round(float(w[1]), 6), sb, se, round(gross / base, 4) if base > 0 else 0.0)


def settle(w: Sequence[float], prev: Sequence[float], exec_a: Sequence[float], exec_b: Sequence[float], days: int = 1) -> tuple[float, list[float], float]:
    """بازده سبد برای یک دوره: (بازده خالص، وزن‌های جابه‌جاشده، گردش).
    `prev` وزن‌های جابه‌جاشده دوره قبل است؛ گردش نسبت به آن حساب می‌شود."""
    r = [b / a - 1 for a, b in zip(exec_a, exec_b)]
    turnover = sum(abs(x - y) for x, y in zip(w, prev))
    gross_ret = sum(x * y for x, y in zip(w, r))
    longs = [max(0.0, x) for x in w]
    lsum = sum(longs)
    perp_long = (max(0.0, lsum - 1.0) / lsum) * lsum if lsum > 0 else 0.0  # بخش لانگ بالای ۱ برابر سرمایه
    shorts = sum(-min(0.0, x) for x in w)
    # شورت‌ها روی پرپ‌اند و فاندینگ دریافتی لحاظ نمی‌شود؛ فقط لانگ اهرمی فاندینگ می‌پردازد
    funding_cost = perp_long * FUNDING_PER_DAY * days
    net = gross_ret - funding_cost - turnover * COST
    net = max(net, -0.99)
    tot = 1 + gross_ret
    drifted = [x * (1 + y) / tot for x, y in zip(w, r)] if tot > 0 else [0.0] * len(w)
    return net, drifted, turnover


@dataclass
class Row:
    day: date
    w: tuple[float, float]
    exec_px: tuple[float, float]  # قیمت 04:00 BTC و ETH
    backfilled: bool = False


@dataclass
class Day:
    day: date
    pnl_pct: float
    equity: float
    btc_hold: float
    exposure: float
    flat: bool
    backfilled: bool


def build_curve(rows: Sequence[Row], initial: float = INITIAL) -> list[Day]:
    """روزهای تسویه‌شده؛ آخرین ردیف هنوز باز است و در خروجی نیست."""
    out: list[Day] = []
    eq, prev = initial, [0.0, 0.0]
    hold = initial
    for a, b in zip(rows, rows[1:]):
        gap = (b.day - a.day).days
        net, prev, _ = settle(a.w, prev, a.exec_px, b.exec_px, days=max(1, gap))
        eq *= 1 + net
        hold *= b.exec_px[0] / a.exec_px[0]
        exposure = abs(a.w[0]) + abs(a.w[1])
        out.append(Day(a.day, net * 100, eq, hold, exposure, exposure < 1e-9, a.backfilled))
    return out


@dataclass
class Gate:
    status: str
    streak: int
    required: int
    days: int
    positive_days: int
    cum_return_pct: float
    max_dd_pct: float
    chance_streak_prob: float
    warnings: list[str]


def evaluate_gate(days: Sequence[Day], required: int = 7, min_days_warn: int = 30) -> Gate:
    """شرط کاربر: چند روز متوالی با سود مثبت. روزهای backfilled و روزهای بدون پوزیشن (flat) نه
    به رشته اضافه می‌کنند و نه آن را می‌شکنند. این شرط ضعیف است؛ احتمال تصادفی همان رشته هم گزارش می‌شود."""
    live = [d for d in days if not d.backfilled and not d.flat]
    streak = 0
    for d in reversed(live):
        if d.pnl_pct > 0:
            streak += 1
        else:
            break
    n = len(live)
    pos = sum(1 for d in live if d.pnl_pct > 0)
    eqs = [d.equity for d in days]
    peak, mdd = INITIAL, 0.0
    for e in eqs:
        peak = max(peak, e)
        mdd = min(mdd, e / peak - 1)
    cum = (eqs[-1] / INITIAL - 1) * 100 if eqs else 0.0
    p0 = 0.5 ** required
    chance = 1 - (1 - p0) ** max(1, n - required + 1) if n >= required else float("nan")
    warns: list[str] = []
    if n < min_days_warn:
        warns.append(f"فقط {n} روز معامله زنده؛ زیر {min_days_warn} روز، رشته مثبت می‌تواند کاملاً تصادفی باشد.")
    if cum <= 0 and n:
        warns.append("سود تجمعی از شروع منفی یا صفر است.")
    if not math.isnan(chance) and chance > 0.05:
        warns.append(f"احتمال اینکه رشته {required}روزه فقط با شانس دیده شود حدود {chance * 100:.0f}٪ است.")
    return Gate("READY_FOR_REVIEW" if streak >= required else "COLLECTING", streak, required, n, pos, round(cum, 2), round(mdd * 100, 2),
                round(chance, 4) if not math.isnan(chance) else float("nan"), warns)


def daterange(a: date, b: date):
    d = a
    while d <= b:
        yield d
        d += timedelta(days=1)
