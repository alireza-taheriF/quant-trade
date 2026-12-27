from __future__ import annotations

import math
from dataclasses import dataclass
from typing import Dict, List, Literal, Optional
import numpy as np

from .winrate import measured_win_rate, table_window

Horizon = Literal["SHORT_TERM", "LONG_TERM"]
Side = Literal["LONG", "SHORT", "NEUTRAL"]
MarketType = Literal["SPOT", "FUTURES"]


@dataclass(frozen=True)
class FactorWeights:
    fundamental: float
    technical: float
    derivatives: float
    news: float
    sentiment: float

    def normalized(self) -> "FactorWeights":
        total = (
            self.fundamental
            + self.technical
            + self.derivatives
            + self.news
            + self.sentiment
        )
        if total <= 0:
            raise ValueError("Sum of weights must be positive.")
        return FactorWeights(
            fundamental=self.fundamental / total,
            technical=self.technical / total,
            derivatives=self.derivatives / total,
            news=self.news / total,
            sentiment=self.sentiment / total,
        )


DEFAULT_WEIGHTS: Dict[Horizon, FactorWeights] = {
    "SHORT_TERM": FactorWeights(0.10, 0.35, 0.30, 0.15, 0.10),
    "LONG_TERM": FactorWeights(0.40, 0.25, 0.10, 0.15, 0.10),
}


@dataclass
class NewsItem:
    sentiment: float  # -1.0 (بسیار منفی) تا +1.0 (بسیار مثبت)
    impact: float     # 0.0 تا 1.0 (شدت اثر خبر)
    hours_ago: float  # چند ساعت از انتشار خبر گذشته


def clamp(value: float, low: float = 0.0, high: float = 100.0) -> float:
    return max(low, min(high, value))


# وزن «خبر خنثی» فرضی که همیشه در مخرج حاضر است. بدون آن، اگر فقط یک خبر
# قدیمی وجود داشته باشد، تقسیم بر مجموع وزن‌ها افت زمانی را خنثی می‌کند و همان
# خبر ۱۰۰ ساعت پیش با شدت کامل روی امتیاز می‌نشیند.
NEWS_PRIOR_WEIGHT = 0.25


def compute_news_score(news_items: List[NewsItem], horizon: Horizon) -> float:
    """محاسبه امتیاز اخبار (0 تا 100) با ضریب افت زمانی نمایی.

    هرچه وزن مؤثر اخبار (شدت × افت زمانی) کمتر باشد، امتیاز به ۵۰ نزدیک‌تر می‌ماند.
    """
    if not news_items:
        return 50.0  # خنثی

    decay_lambda = 0.05 if horizon == "SHORT_TERM" else 0.01
    weighted_sum = 0.0
    total_weight = 0.0

    for item in news_items:
        age = max(0.0, item.hours_ago)
        impact = clamp(item.impact, 0.0, 1.0)
        sentiment = clamp(item.sentiment, -1.0, 1.0)
        decay = math.exp(-decay_lambda * age)
        w = impact * decay
        weighted_sum += sentiment * w
        total_weight += w

    raw = weighted_sum / (total_weight + NEWS_PRIOR_WEIGHT)  # بین -1 تا +1
    return round(clamp(50.0 + 50.0 * raw), 2)


def compute_contrarian_sentiment(fear_greed_index: float) -> float:
    """شاخص ترس و طمع با منطق معکوس: ترس شدید = فرصت خرید بالاتر."""
    fg = clamp(fear_greed_index, 0.0, 100.0)
    return round(100.0 - fg, 2)


def compute_atr(highs: List[float], lows: List[float], closes: List[float], period: int = 14) -> float:
    """محاسبه نوسان‌پذیری واقعی بازار (ATR)."""
    if len(closes) < 2:
        raise ValueError("At least 2 candles are required to compute ATR.")

    trs = []
    for i in range(1, len(closes)):
        tr = max(
            highs[i] - lows[i],
            abs(highs[i] - closes[i - 1]),
            abs(lows[i] - closes[i - 1]),
        )
        trs.append(tr)

    window = trs[-period:] if len(trs) >= period else trs
    return float(np.mean(window))


def generate_signal(
    symbol: str,
    current_price: float,
    atr: float,
    fundamental_score: float,
    technical_score: float,
    derivatives_score: float,
    news_items: List[NewsItem],
    fear_greed_index: float,
    historical_accuracy_pct: float,
    horizon: Horizon = "SHORT_TERM",
    custom_weights: Optional[FactorWeights] = None,
) -> Dict:
    """موتور اصلی تولید سیگنال، رنج قیمتی و درصد اطمینان واقعی."""
    if current_price <= 0 or atr <= 0:
        raise ValueError("Price and ATR must be positive.")

    weights = (custom_weights or DEFAULT_WEIGHTS[horizon]).normalized()

    f_score = clamp(fundamental_score)
    t_score = clamp(technical_score)
    d_score = clamp(derivatives_score)
    n_score = compute_news_score(news_items, horizon)
    m_score = compute_contrarian_sentiment(fear_greed_index)

    total_score = round(
        weights.fundamental * f_score
        + weights.technical * t_score
        + weights.derivatives * d_score
        + weights.news * n_score
        + weights.sentiment * m_score,
        2,
    )

    # تعیین جهت سیگنال
    if total_score >= 60.0:
        direction: Side = "LONG"
    elif total_score <= 40.0:
        direction = "SHORT"
    else:
        direction = "NEUTRAL"

    # همگرایی ۵ فاکتور فقط برای اطلاع نمایش داده می‌شود، نه به‌عنوان احتمال موفقیت.
    factors = [f_score, t_score, d_score, n_score, m_score]
    std_dev = float(np.std(factors))
    alignment_score = clamp(100.0 * (1.0 - std_dev / 50.0))
    hist_acc = clamp(historical_accuracy_pct)
    # نرخ برد واقعی سیگنال‌های مشابه روی داده واقعی (جایگزین «دقت واقعی» قبلی که
    # ترکیب نرخ برد و همگرایی بود و در بک‌تست ۱۳ تا ۳۹ واحد بیش‌برآورد داشت).
    win_rate, win_n = measured_win_rate(horizon, direction, total_score)
    confidence_score = win_rate

    # ضرایب ATR برای رنج ورود، حد ضرر و اهداف سه‌گانه
    mult = 1.0 if horizon == "SHORT_TERM" else 2.2
    step = atr * mult

    if direction == "SHORT":
        entry_low = current_price - 0.1 * step
        entry_high = current_price + 0.3 * step
        stop_loss = current_price + 1.5 * step
        tp1 = max(0.00000001, current_price - 1.5 * step)
        tp2 = max(0.00000001, current_price - 3.0 * step)
        tp3 = max(0.00000001, current_price - 4.5 * step)
    else:
        entry_low = max(0.00000001, current_price - 0.3 * step)
        entry_high = current_price + 0.1 * step
        stop_loss = max(0.00000001, current_price - 1.5 * step)
        tp1 = current_price + 1.5 * step
        tp2 = current_price + 3.0 * step
        tp3 = current_price + 4.5 * step

    return {
        "symbol": symbol.upper(),
        "horizon": horizon,
        "direction": direction,
        # برای NEUTRAL رنج قیمت فقط جنبه اطلاعاتی دارد و Auto-Bot نباید آن را اجرا کند.
        "actionable": direction != "NEUTRAL",
        "total_score": total_score,
        # confidence_score همان نرخ برد واقعی است (برای سازگاری نام قبلی حفظ شده)
        "confidence_score": confidence_score,
        "confidence_kind": "historical_tp1_before_stop",
        "forecast_probability_up": None,
        "win_rate_pct": win_rate,
        "win_rate_samples": win_n,
        "win_rate_window": table_window(),
        "alignment_score": round(alignment_score, 2),
        "historical_accuracy": round(hist_acc, 2),
        "price_range": {
            "current_price": round(current_price, 6),
            "entry_low": round(entry_low, 6),
            "entry_high": round(entry_high, 6),
            "stop_loss": round(stop_loss, 6),
            "tp1": round(tp1, 6),
            "tp2": round(tp2, 6),
            "tp3": round(tp3, 6),
        },
        "factors": {
            "fundamental": round(f_score, 2),
            "technical": round(t_score, 2),
            "derivatives": round(d_score, 2),
            "news": round(n_score, 2),
            "sentiment": round(m_score, 2),
        },
    }


def calculate_trade_pnl(
    margin_usd: float,
    leverage: int,
    entry_price: float,
    target_price: float,
    stop_loss: float,
    side: Literal["LONG", "SHORT"],
    market_type: MarketType = "FUTURES",
    fee_rate_per_side: float = 0.0005,
    funding_rate_8h: float = 0.0001,
    hold_hours: float = 24.0,
) -> Dict:
    """ماشین‌حساب دقیق سود و زیان خالص، قیمت لیکوئید شدن و نسبت R/R."""
    if margin_usd <= 0 or entry_price <= 0:
        raise ValueError("Margin and entry price must be positive.")

    eff_leverage = 1 if market_type == "SPOT" else max(1, leverage)
    position_size = margin_usd * eff_leverage

    if side == "LONG":
        target_pct = (target_price - entry_price) / entry_price
        sl_pct = (stop_loss - entry_price) / entry_price
        liq_price = (
            None
            if market_type == "SPOT" or eff_leverage == 1
            else round(entry_price * (1.0 - (1.0 / eff_leverage) + 0.005), 6)
        )
    else:
        target_pct = (entry_price - target_price) / entry_price
        sl_pct = (entry_price - stop_loss) / entry_price
        liq_price = (
            None
            if market_type == "SPOT" or eff_leverage == 1
            else round(entry_price * (1.0 + (1.0 / eff_leverage) - 0.005), 6)
        )

    exchange_fee = position_size * fee_rate_per_side * 2.0
    est_funding = (
        0.0
        if market_type == "SPOT"
        else position_size * funding_rate_8h * (max(0.0, hold_hours) / 8.0)
    )

    gross_profit = position_size * target_pct
    net_profit = gross_profit - exchange_fee - est_funding

    gross_loss = position_size * sl_pct
    net_loss = gross_loss - exchange_fee - est_funding

    risk_abs = abs(net_loss) if net_loss < 0 else 1e-9
    rr_ratio = round(net_profit / risk_abs, 2) if net_profit > 0 else 0.0

    return {
        "position_size_usd": round(position_size, 2),
        "effective_leverage": eff_leverage,
        "exchange_fee_usd": round(exchange_fee, 4),
        "est_funding_usd": round(est_funding, 4),
        "net_profit_usd": round(net_profit, 2),
        "roi_pct": round((net_profit / margin_usd) * 100.0, 2),
        "net_loss_at_sl_usd": round(net_loss, 2),
        "risk_reward_ratio": rr_ratio,
        "liquidation_price": liq_price,
    }


def run_backtest(
    closes: List[float],
    scores: List[float],
    initial_capital: float = 10000.0,
    entry_threshold: float = 60.0,
    exit_threshold: float = 45.0,
    fee_rate: float = 0.0005,
    allow_short: bool = False,
    short_entry_threshold: float = 40.0,
    short_exit_threshold: float = 55.0,
    execution_lag: int = 1,
) -> Dict:
    """موتور بک‌تست سریع برای Strategy Studio.

    - امتیاز کندل t فقط بعد از بسته شدن همان کندل معلوم است، پس سفارش روی قیمت
      کندل t + execution_lag پر می‌شود (پیش‌فرض ۱). اجرا روی همان کندل یعنی
      نگاه به آینده و نتیجه بک‌تست را خوش‌بینانه می‌کند.
    - افت سرمایه (Drawdown) روی ارزش لحظه‌ای پوزیشن باز حساب می‌شود، نه فقط
      هنگام بستن معامله.
    - پوزیشنی که تا آخر سری باز مانده در equity لحاظ می‌شود ولی معامله بسته‌شده
      حساب نمی‌شود (open_position در خروجی).
    """
    if len(closes) != len(scores) or len(closes) < 5:
        raise ValueError("Closes and scores must have equal length >= 5.")
    if execution_lag < 0:
        raise ValueError("execution_lag must be >= 0.")

    capital = initial_capital
    position = 0  # +1 لانگ، -1 شورت، 0 بدون پوزیشن
    entry_price = 0.0
    wins = losses = 0
    gross_wins = gross_losses = 0.0
    peak_equity = initial_capital
    max_drawdown_pct = 0.0
    equity_curve: List[float] = []
    pending: Optional[int] = None  # پوزیشن هدف که در کندل بعدی اجرا می‌شود
    pending_at = -1

    def fill(target: int, price: float) -> None:
        nonlocal capital, position, entry_price, wins, losses, gross_wins, gross_losses
        if position != 0 and target != position:
            pnl_pct = position * (price - entry_price) / entry_price
            net_pnl = capital * pnl_pct - capital * fee_rate * 2.0
            capital += net_pnl
            if net_pnl > 0:
                wins += 1
                gross_wins += net_pnl
            else:
                losses += 1
                gross_losses += abs(net_pnl)
            position = 0
        if target != 0 and position == 0:
            position = target
            entry_price = price

    def mark(price: float) -> float:
        if position == 0:
            return capital
        return capital * (1.0 + position * (price - entry_price) / entry_price)

    for i, (price, score) in enumerate(zip(closes, scores)):
        if pending is not None and i >= pending_at:
            target, pending = pending, None
            fill(target, price)

        # تصمیم بر اساس امتیاز همین کندل، اجرا در کندل بعد
        desired: Optional[int] = None
        if position == 0:
            if score >= entry_threshold:
                desired = 1
            elif allow_short and score <= short_entry_threshold:
                desired = -1
        elif position == 1 and score <= exit_threshold:
            desired = -1 if allow_short and score <= short_entry_threshold else 0
        elif position == -1 and score >= short_exit_threshold:
            desired = 1 if score >= entry_threshold else 0

        if desired is not None:
            pending, pending_at = desired, i + execution_lag
            if execution_lag == 0:
                # اجرای فوری روی همین قیمت (فقط برای مقایسه؛ دچار نگاه به آینده است)
                pending = None
                fill(desired, price)

        equity = mark(price)
        peak_equity = max(peak_equity, equity)
        if peak_equity > 0:
            max_drawdown_pct = max(max_drawdown_pct, (peak_equity - equity) / peak_equity * 100.0)
        equity_curve.append(round(equity, 2))

    final_equity = mark(closes[-1])
    total_trades = wins + losses
    win_rate = round((wins / total_trades) * 100.0, 2) if total_trades > 0 else 0.0
    profit_factor = (
        round(gross_wins / gross_losses, 2)
        if gross_losses > 0
        else (99.99 if gross_wins > 0 else 0.0)
    )

    return {
        "initial_capital": initial_capital,
        "final_capital": round(final_equity, 2),
        "realized_capital": round(capital, 2),
        "total_return_pct": round(((final_equity - initial_capital) / initial_capital) * 100.0, 2),
        "total_trades": total_trades,
        "win_rate_pct": win_rate,
        "profit_factor": profit_factor,
        "max_drawdown_pct": round(max_drawdown_pct, 2),
        "open_position": {0: None, 1: "LONG", -1: "SHORT"}[position],
        "execution_lag": execution_lag,
        "equity_curve": equity_curve,
    }
