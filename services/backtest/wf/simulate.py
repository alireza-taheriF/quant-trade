"""شبیه‌ساز معامله کاغذی کندل‌به‌کندل (Walk-Forward).

قواعد ضد نگاه به آینده:
- تصمیم کندل t فقط از داده‌ای ساخته می‌شود که تا بسته شدن همان کندل منتشر شده.
- سفارش در باز شدن کندل t+1 پر می‌شود، با کارمزد taker و لغزش، و اگر قیمت باز شدن
  خارج از رنج ورود باشد (محافظ لغزش) اجرا نمی‌شود.
- اگر یک کندل هم حد ضرر و هم حد سود را لمس کند، فرض بدبینانه: اول حد ضرر.
- فاندینگ واقعی هر ۸ ساعت از پوزیشن‌های فیوچرز کم یا به آن اضافه می‌شود.
- «دقت تاریخی» هر کوین از معاملات بسته‌شده خود شبیه‌ساز تا همان لحظه می‌آید.
- مدل یادگیرنده (نسخه ۲) فقط روی سیگنال‌هایی آموزش می‌بیند که نتیجه‌شان قبل از زمان
  آموزش معلوم شده است.
"""
from __future__ import annotations

import math
import warnings
from dataclasses import dataclass, field

import numpy as np
import pandas as pd

from .data import BAR, Panel, monthly_universe
from .model import FEATURES, Logistic

FACTOR_COLS = ["technical", "derivatives", "sentiment"]  # فاکتورهایی که داده تاریخی point-in-time دارند


@dataclass
class Config:
    name: str = "v1"
    weights: dict = field(default_factory=lambda: {"fundamental": 10, "technical": 35, "derivatives": 30, "news": 15, "sentiment": 10})
    long_th: float = 60.0
    short_th: float = 40.0
    min_conf: float = 65.0
    use_model: bool = False
    calibrated: bool = False  # «دقت واقعی» = نرخ موفقیت مشاهده‌شده سیگنال‌های مشابه گذشته
    flip_exit: bool = True    # خروج وقتی امتیاز به سمت مخالف برود
    p_min: float = 0.55
    regime_filter: bool = False
    train_days: int = 365
    min_train: int = 150
    max_positions: int = 8
    risk_pct: float = 1.0
    alloc_cap_pct: float = 25.0
    max_lev: int = 5
    daily_stop_pct: float = 5.0
    fee: float = 0.0005
    slippage: float = 0.0005
    time_stop_bars: int = 30
    atr_mult: float = 1.0
    top_n: int = 40
    initial: float = 10_000.0
    hwm_rate: float = 0.15


@dataclass
class Position:
    sym: str
    side: int  # +1 لانگ، −1 شورت
    entry: float
    qty: float  # مقدار کامل اولیه (واحد کوین)
    remaining: float
    lev: int
    sl: float
    tps: list[float]
    tp_hit: int
    opened_i: int
    opened_t: pd.Timestamp
    margin: float
    conf: float
    pnl: float = 0.0  # تحقق‌یافته شامل کارمزد و فاندینگ
    fees: float = 0.0
    funding: float = 0.0


def _regime(panel: Panel) -> pd.Series:
    """رژیم بازار: بسته شدن روزانه BTC بالای EMA پنجاه‌روزه = +1، پایین = −1.
    روز D فقط بعد از بسته شدن D معلوم است → از شروع D+1 قابل استفاده."""
    btc = panel.close["BTC"].dropna().resample("1D").last()
    ema = btc.ewm(span=50, adjust=False).mean()
    r = np.sign(btc - ema)
    r.index = r.index + pd.Timedelta(days=1)
    return r.reindex(panel.index, method="ffill").fillna(0)


def _scores(panel: Panel, w: dict) -> tuple[np.ndarray, np.ndarray]:
    """امتیاز ترکیبی و همگرایی هر [کندل، نماد]، فقط روی فاکتورهای موجود."""
    T, S = len(panel.index), len(panel.symbols)
    score = np.full((T, S), np.nan)
    align = np.full((T, S), np.nan)
    wv = np.array([max(0.0, w.get(c, 0.0)) for c in FACTOR_COLS])
    for j, s in enumerate(panel.symbols):
        F = panel.factors[s][FACTOR_COLS].to_numpy(dtype=float)
        m = ~np.isnan(F)
        ws = (m * wv).sum(axis=1)
        tot = np.where(m, F, 0) @ wv
        with np.errstate(invalid="ignore", divide="ignore"), warnings.catch_warnings():
            warnings.simplefilter("ignore", RuntimeWarning)
            score[:, j] = np.where(ws > 0, tot / ws, np.nan)
            mean = np.nanmean(np.where(m, F, np.nan), axis=1)
            std = np.sqrt(np.nanmean((np.where(m, F, np.nan) - mean[:, None]) ** 2, axis=1))
        align[:, j] = np.clip(100 * (1 - std / 50), 0, 100)
    return score, align


def _levels(price: float, step: float, side: int) -> tuple[float, float, float, list[float]]:
    """همان فرمول generate_signal: رنج ورود، حد ضرر ۱٫۵ گام، سه هدف ۱٫۵/۳/۴٫۵ گام."""
    if side == 1:
        return price - 0.3 * step, price + 0.1 * step, price - 1.5 * step, [price + 1.5 * step, price + 3 * step, price + 4.5 * step]
    return price - 0.1 * step, price + 0.3 * step, price + 1.5 * step, [price - 1.5 * step, price - 3 * step, price - 4.5 * step]


def evaluate_signals(panel: Panel, cfg: Config, start: pd.Timestamp, end: pd.Timestamp, horizon: int = 30) -> pd.DataFrame:
    """ارزیابی سیگنال‌ها مستقل از اجرای معامله: یک نمونه در روز برای هر نماد جهان همان ماه.

    outcome = 1 اگر TP1 قبل از SL لمس شود، 0 اگر SL اول باشد (یا هر دو در یک کندل)،
    NaN اگر هیچ‌کدام تا horizon کندل لمس نشوند. resolve_i = کندلی که نتیجه در آن معلوم شد؛
    مدل یادگیرنده فقط سیگنال‌هایی را می‌بیند که resolve_i آن‌ها قبل از زمان آموزش است.
    """
    score, align = _scores(panel, cfg.weights)
    regime = _regime(panel).to_numpy()
    idx = panel.index
    O, H, L, C, A = (panel.open.to_numpy(), panel.high.to_numpy(), panel.low.to_numpy(), panel.close.to_numpy(), panel.atr.to_numpy())
    col = {s: j for j, s in enumerate(panel.symbols)}
    rows = []
    month = None
    uni: list[str] = []
    for i, t in enumerate(idx):
        if t < start or t >= end:
            continue
        if (t + BAR).hour != 0:  # نمونه روزانه: کندلی که ساعت 00:00 UTC بسته می‌شود
            continue
        ms = pd.Timestamp(year=t.year, month=t.month, day=1, tz="UTC")
        if ms != month:
            month, uni = ms, monthly_universe(panel, ms, cfg.top_n)
        for s in uni:
            j = col[s]
            sc, p, atr = score[i, j], C[i, j], A[i, j]
            if not (np.isfinite(sc) and np.isfinite(p) and np.isfinite(atr) and atr > 0):
                continue
            side = 1 if sc >= cfg.long_th else -1 if sc <= cfg.short_th else 0
            if side == 0 or (side == -1 and not panel.has_futures[s]):
                continue
            lo, hi, sl, tps = _levels(p, atr * cfg.atr_mult, side)
            outcome, resolve = np.nan, None
            for k in range(i + 1, min(i + 1 + horizon, len(idx))):
                h, l_ = H[k, j], L[k, j]
                if not np.isfinite(h):
                    break
                hit_sl = l_ <= sl if side == 1 else h >= sl
                hit_tp = h >= tps[0] if side == 1 else l_ <= tps[0]
                if hit_sl:
                    outcome, resolve = 0.0, k
                    break
                if hit_tp:
                    outcome, resolve = 1.0, k
                    break
            f = panel.factors[s].iloc[i]
            adj = lambda v: v if side == 1 else 100 - v  # noqa: E731  ویژگی‌ها هم‌جهت با سیگنال
            rows.append(
                {
                    "i": i, "time": t, "sym": s, "side": side, "score": sc,
                    "technical": adj(f["technical"]), "derivatives": adj(f["derivatives"]), "sentiment": adj(f["sentiment"]),
                    "score_adj": adj(sc), "alignment": align[i, j], "regime": regime[i] * side,
                    "atr_pct": atr / p * 100, "is_short": float(side == -1),
                    "outcome": outcome, "resolve_i": resolve if resolve is not None else len(idx) + 10**6,
                }
            )
    df = pd.DataFrame(rows)
    return df


CAL_BINS = [60.0, 62.0, 64.0, 67.0, 70.0, 101.0]


class Calibrator:
    """جدول نرخ موفقیت (TP1 پیش از SL) بر حسب قدرت سیگنال و جهت، با انقباض به نرخ پایه.

    فقط از سیگنال‌هایی ساخته می‌شود که نتیجه‌شان قبل از زمان ساخت معلوم شده است.
    """

    def __init__(self, train: pd.DataFrame, k: float = 20.0):
        self.base = float(train.outcome.mean()) if len(train) else 0.5
        self.table: dict[tuple[int, int], float] = {}
        if len(train):
            b = np.digitize(train.score_adj.clip(60, 100).to_numpy(), CAL_BINS) - 1
            for side in (1, -1):
                for k_bin in range(len(CAL_BINS) - 1):
                    m = (train.side.to_numpy() == side) & (b == k_bin)
                    n = int(m.sum())
                    hits = float(train.outcome.to_numpy()[m].sum())
                    side_base = float(train.outcome[train.side == side].mean()) if (train.side == side).any() else self.base
                    self.table[(side, k_bin)] = (hits + k * side_base) / (n + k)

    def prob(self, side: int, score_adj: float) -> float:
        k_bin = int(np.digitize([min(max(score_adj, 60.0), 100.0)], CAL_BINS)[0] - 1)
        return self.table.get((side, k_bin), self.base)


def _feature_matrix(df: pd.DataFrame) -> np.ndarray:
    m = df.rename(columns={"score_adj": "score_f"})
    cols = ["technical", "derivatives", "sentiment", "score_f", "alignment", "regime", "atr_pct", "is_short"]
    assert len(cols) == len(FEATURES)
    return m[cols].fillna(50).to_numpy(dtype=float)


def simulate(panel: Panel, cfg: Config, start: str, end: str, signals: pd.DataFrame | None = None) -> dict:
    t0, t1 = pd.Timestamp(start, tz="UTC"), pd.Timestamp(end, tz="UTC")
    idx = panel.index
    O, H, L, C, A = (panel.open.to_numpy(), panel.high.to_numpy(), panel.low.to_numpy(), panel.close.to_numpy(), panel.atr.to_numpy())
    syms = panel.symbols
    col = {s: j for j, s in enumerate(syms)}
    score, align = _scores(panel, cfg.weights)
    regime = _regime(panel).to_numpy()
    F = {s: panel.factors[s][FACTOR_COLS].to_numpy(dtype=float) for s in syms}

    # فاندینگ هر نماد به‌صورت آرایه زمانی برای جمع سریع در هر کندل
    fund = {}
    for s in syms:
        f = panel.funding[s]
        fund[s] = (f.index.values.astype("datetime64[ns]").astype(np.int64), f.to_numpy()) if len(f) else None

    # سیگنال‌های ارزیابی‌شده برای یادگیری (فقط نسخه مدل‌دار)
    if (cfg.use_model or cfg.calibrated) and signals is None:
        signals = evaluate_signals(panel, cfg, t0 - pd.Timedelta(days=cfg.train_days + 40), t1)

    equity = cfg.initial  # سرمایه نقد (تحقق‌یافته)
    positions: dict[str, Position] = {}
    pending: dict[str, dict] = {}
    exits_next: set[str] = set()
    trades: list[dict] = []
    curve: list[tuple[pd.Timestamp, float]] = []
    track: dict[str, list[int]] = {}  # برد/باخت معاملات بسته‌شده هر نماد
    cum_pnl = 0.0
    hwm = 0.0
    fees_hwm = 0.0
    day = None
    day_start_eq = equity
    day_realized = 0.0
    blocked_day = None
    month = None
    universe: list[str] = []
    model: Logistic | None = None
    calib: Calibrator | None = None
    model_log: list[dict] = []
    decisions: list[dict] = []

    def mark(i: int) -> float:
        u = 0.0
        for p in positions.values():
            px = C[i, col[p.sym]]
            if np.isfinite(px):
                u += p.side * (px - p.entry) * p.remaining
        return equity + u

    def realize(p: Position, qty: float, px: float, i: int, reason: str) -> None:
        nonlocal equity, day_realized
        slip = px * cfg.slippage
        fill = px - slip * p.side
        gross = p.side * (fill - p.entry) * qty
        fee = fill * qty * cfg.fee
        p.pnl += gross - fee
        p.fees += fee
        p.remaining -= qty
        equity += gross - fee
        day_realized += gross - fee

    def close_trade(p: Position, i: int, reason: str) -> None:
        nonlocal cum_pnl, hwm, fees_hwm
        positions.pop(p.sym, None)
        win = p.pnl > 0
        track.setdefault(p.sym, []).append(int(win))
        cum_pnl += p.pnl
        fee = 0.0
        if cum_pnl > hwm:
            fee = (cum_pnl - hwm) * cfg.hwm_rate
            hwm = cum_pnl
            fees_hwm += fee
        trades.append(
            {
                "sym": p.sym, "side": "LONG" if p.side == 1 else "SHORT", "open": p.opened_t, "close": idx[i],
                "entry": p.entry, "lev": p.lev, "margin": p.margin, "pnl": p.pnl, "fees": p.fees, "funding": p.funding,
                "tp_hit": p.tp_hit, "reason": reason, "conf": p.conf, "hwm_fee": fee, "bars": i - p.opened_i,
            }
        )

    for i, t in enumerate(idx):
        if t < t0 - BAR or t >= t1:
            continue
        # ── شروع روز: سقف ضرر روزانه
        d = t.normalize()
        if d != day:
            day, day_start_eq, day_realized = d, mark(i - 1) if i else equity, 0.0
        # ── شروع ماه: جهان کوین‌ها و آموزش دوباره مدل
        ms = pd.Timestamp(year=t.year, month=t.month, day=1, tz="UTC")
        if ms != month and t >= t0:
            month = ms
            universe = monthly_universe(panel, ms, cfg.top_n)
            if cfg.calibrated:
                tr = signals[(signals["resolve_i"] < i) & (signals["time"] >= ms - pd.Timedelta(days=cfg.train_days)) & signals["outcome"].notna()]
                calib = Calibrator(tr) if len(tr) >= cfg.min_train else None
                model_log.append({"month": ms, "n_train": len(tr), "base_rate": float(tr.outcome.mean()) if len(tr) else math.nan, "active": calib is not None})
            if cfg.use_model:
                train = signals[(signals["resolve_i"] < i) & (signals["time"] >= ms - pd.Timedelta(days=cfg.train_days)) & signals["outcome"].notna()]
                if len(train) >= cfg.min_train:
                    model = Logistic(l2=5.0).fit(_feature_matrix(train), train["outcome"].to_numpy())
                model_log.append({"month": ms, "n_train": len(train), "base_rate": float(train["outcome"].mean()) if len(train) else math.nan, "active": model is not None})

        if t < t0:
            continue

        # ── ۱) اجرای سفارش‌های تصمیم‌گرفته‌شده در کندل قبل، با قیمت باز شدن همین کندل
        for s in list(exits_next):
            if s in positions and np.isfinite(O[i, col[s]]):
                p = positions[s]
                realize(p, p.remaining, O[i, col[s]], i, "flip")
                close_trade(p, i, "سیگنال معکوس")
        exits_next.clear()
        for s, o in list(pending.items()):
            j = col[s]
            op = O[i, j]
            if not np.isfinite(op) or s in positions or len(positions) >= cfg.max_positions:
                continue
            if not (o["lo"] <= op <= o["hi"]):  # محافظ لغزش: باز شدن خارج از رنج ورود
                decisions.append({**o["meta"], "status": "skipped_slippage"})
                continue
            fill = op + op * cfg.slippage * o["side"]
            cur_eq = mark(i - 1)
            sl_dist = abs(fill - o["sl"]) / fill
            if sl_dist <= 0:
                continue
            notional = cur_eq * cfg.risk_pct / 100 / sl_dist
            lev_cap = cfg.max_lev if panel.has_futures[s] else 1
            notional = min(notional, cur_eq * cfg.alloc_cap_pct / 100 * lev_cap)
            lev = int(min(lev_cap, max(1, math.ceil(notional / (cur_eq * cfg.alloc_cap_pct / 100)))))
            margin = notional / lev
            used = sum(p.margin for p in positions.values())
            if used + margin > cur_eq:
                decisions.append({**o["meta"], "status": "skipped_margin"})
                continue
            qty = notional / fill
            fee = notional * cfg.fee
            equity -= fee
            day_realized -= fee
            positions[s] = Position(s, o["side"], fill, qty, qty, lev, o["sl"], o["tps"], 0, i, t, margin, o["conf"], pnl=-fee, fees=fee)
            decisions.append({**o["meta"], "status": "filled"})
        pending.clear()

        # ── ۲) مدیریت پوزیشن‌ها در طول همین کندل
        t_ns, t_end_ns = t.value, (t + BAR).value
        for s in list(positions):
            p = positions[s]
            j = col[s]
            h, l_, c, op = H[i, j], L[i, j], C[i, j], O[i, j]
            if not np.isfinite(c):  # جفت‌ارز از بازار حذف شد: با آخرین قیمت بسته می‌شود
                last = C[: i, j][np.isfinite(C[: i, j])][-1]
                realize(p, p.remaining, last, i, "delist")
                close_trade(p, i, "حذف از بازار")
                continue
            if fund[s] is not None and p.lev >= 1 and panel.has_futures[s]:
                ts, rates = fund[s]
                m = (ts > t_ns) & (ts <= t_end_ns)
                if m.any():
                    fpay = -p.side * float(rates[m].sum()) * p.remaining * c
                    p.funding += fpay
                    p.pnl += fpay
                    equity += fpay
                    day_realized += fpay
            liq = p.entry * (1 - p.side / p.lev + p.side * 0.005) if p.lev > 1 else None
            stop = p.sl
            if liq is not None:
                stop = max(stop, liq) if p.side == 1 else min(stop, liq)
            gap = op <= stop if p.side == 1 else op >= stop
            hit_stop = l_ <= stop if p.side == 1 else h >= stop
            if gap or hit_stop:
                px = op if gap else stop
                reason = "لیکوئید" if liq is not None and stop == liq else ("حد ضرر" if p.tp_hit == 0 else "حد ضرر متحرک")
                realize(p, p.remaining, px, i, "sl")
                close_trade(p, i, reason)
                continue
            for k in range(p.tp_hit, 3):
                tp = p.tps[k]
                if (h >= tp) if p.side == 1 else (l_ <= tp):
                    q = p.qty / 3 if k < 2 else p.remaining
                    realize(p, min(q, p.remaining), tp, i, f"tp{k + 1}")
                    p.tp_hit = k + 1
                    p.sl = p.entry if k == 0 else p.tps[0]
                else:
                    break
            if p.remaining <= 1e-12:
                close_trade(p, i, "حد سود ۳")
                continue
            if i - p.opened_i >= cfg.time_stop_bars:
                realize(p, p.remaining, c, i, "time")
                close_trade(p, i, "سقف زمان")

        eq_now = mark(i)
        curve.append((t, eq_now))

        # ── ۳) تصمیم‌گیری در بسته شدن کندل
        if blocked_day != day and day_realized <= -day_start_eq * cfg.daily_stop_pct / 100:
            blocked_day = day
        for s in syms:
            j = col[s]
            sc = score[i, j]
            if s in positions and np.isfinite(sc):
                p = positions[s]
                if cfg.flip_exit and ((p.side == 1 and sc <= cfg.short_th) or (p.side == -1 and sc >= cfg.long_th)):
                    exits_next.add(s)
        if blocked_day == day or i + 1 >= len(idx):
            continue
        cands = []
        for s in universe:
            if s in positions:
                continue
            j = col[s]
            sc, px, atr = score[i, j], C[i, j], A[i, j]
            if not (np.isfinite(sc) and np.isfinite(px) and np.isfinite(atr) and atr > 0):
                continue
            side = 1 if sc >= cfg.long_th else -1 if sc <= cfg.short_th else 0
            if side == 0 or (side == -1 and not panel.has_futures[s]):
                continue
            if cfg.regime_filter and regime[i] * side < 0:
                continue
            wins = track.get(s, [])
            hist = (sum(wins) + 5 * 0.45) / (len(wins) + 5) * 100
            conf = 0.5 * hist + 0.5 * align[i, j]
            prob = math.nan
            if cfg.use_model:
                if model is None:
                    continue  # تا داده آموزشی کافی نباشد، نسخه ۲ معامله نمی‌کند
                f = F[s][i]
                adj = lambda v: v if side == 1 else 100 - v  # noqa: E731
                x = np.array([[adj(f[0]), adj(f[1]), adj(f[2]), adj(sc), align[i, j], regime[i] * side, atr / px * 100, float(side == -1)]])
                prob = float(model.predict(np.nan_to_num(x, nan=50))[0])
                conf = prob * 100
                if prob < cfg.p_min:
                    continue
            elif cfg.calibrated:
                if calib is None:
                    continue
                prob = calib.prob(side, sc if side == 1 else 100 - sc)
                conf = prob * 100
                if prob < cfg.p_min:
                    continue
            elif conf < cfg.min_conf:
                continue
            lo, hi, sl, tps = _levels(px, atr * cfg.atr_mult, side)
            cands.append((conf, s, {"side": side, "lo": lo, "hi": hi, "sl": sl, "tps": tps, "conf": conf,
                                    "meta": {"time": t, "sym": s, "side": side, "score": sc, "conf": conf, "prob": prob}}))
        free = cfg.max_positions - len(positions)
        for conf, s, o in sorted(cands, key=lambda x: -x[0])[: max(0, free)]:
            pending[s] = o

    # بستن پوزیشن‌های باقی‌مانده در پایان دوره
    last_i = max(k for k, t in enumerate(idx) if t < t1)
    for p in list(positions.values()):
        realize(p, p.remaining, C[last_i, col[p.sym]], last_i, "end")
        close_trade(p, last_i, "پایان دوره")

    eq = pd.Series(dict(curve)).sort_index()
    return {"config": cfg, "equity": eq, "trades": pd.DataFrame(trades), "fees_hwm": fees_hwm,
            "model_log": pd.DataFrame(model_log), "decisions": pd.DataFrame(decisions), "signals": signals}
