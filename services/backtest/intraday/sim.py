"""شبیه‌ساز پرتفوی درون‌روزی با ۱۰٬۰۰۰ دلار.

قواعد (بدبینانه):
- تصمیم در بسته شدن کندل t، ورود در قیمت باز شدن کندل t+1.
- کارمزد و لغزش در ورود و خروج هر دو کسر می‌شوند.
- حد ضرر k×ATR؛ اگر کندلی هم حد ضرر را لمس کند هم کندل خروج باشد، اول حد ضرر.
  اگر قیمت باز شدن از حد ضرر رد شده باشد (گپ)، در قیمت باز شدن بسته می‌شود.
- خروج زمانی: بسته شدن کندل t+H (مدت نگه‌داری = H کندل = ۱۵/۳۰/۶۰ دقیقه × H).
- حداکثر یک پوزیشن در هر کوین، سقف پوزیشن هم‌زمان، اندازه = سهم ثابت از سرمایه × اهرم.
- سقف ضرر روزانه: اگر سرمایه از شروع روز (UTC) بیش از daily_stop افت کند، آن روز معامله جدید نه.
- فاندینگ برای نگه‌داری کمتر از ۸ ساعت نادیده گرفته شده (اثر در حد ±۰٫۰۱٪ در هر عبور).
"""
from __future__ import annotations

from dataclasses import dataclass, asdict

import numpy as np
import pandas as pd


@dataclass
class SimConfig:
    hold_bars: int = 4
    stop_atr: float = 1.5
    max_positions: int = 5
    alloc: float = 0.2          # سهم هر پوزیشن از سرمایه (قبل از اهرم)
    leverage: float = 1.0
    fee: float = 0.0005         # taker فیوچرز
    slippage: float = 0.0002    # ۱۰ کوین پرحجم، سفارش ۲ تا ۱۰ هزار دلاری
    daily_stop: float = 0.05
    initial: float = 10_000.0
    # ورود: "taker" = مارکت در باز شدن کندل بعد. "maker" = سفارش لیمیت در قیمت بسته شدن کندل سیگنال؛
    # فقط اگر کندل بعد از آن قیمت عبور کند (low < limit برای لانگ) پر می‌شود، وگرنه لغو. کارمزد maker، بدون لغزش.
    entry: str = "taker"
    maker_fee: float = 0.0002
    stop_sqrt_h: bool = False   # حد ضرر = stop_atr × ATR × √H (نگه‌داری طولانی‌تر، نوسان بیشتر)


def simulate(panel: dict[str, pd.DataFrame], signals: dict[str, pd.Series], cfg: SimConfig,
             strength: dict[str, pd.Series] | None = None) -> tuple[pd.Series, pd.DataFrame]:
    """panel[sym]: open/high/low/close/atr_pct. signals[sym]: −1/0/+1 در بسته شدن هر کندل.
    strength: برای اولویت وقتی سیگنال‌ها از ظرفیت بیشترند (بزرگ‌تر = اول)."""
    syms = list(panel)
    idx = panel[syms[0]].index
    O = np.column_stack([panel[s]["open"].reindex(idx).to_numpy() for s in syms])
    H = np.column_stack([panel[s]["high"].reindex(idx).to_numpy() for s in syms])
    L = np.column_stack([panel[s]["low"].reindex(idx).to_numpy() for s in syms])
    C = np.column_stack([panel[s]["close"].reindex(idx).to_numpy() for s in syms])
    A = np.column_stack([panel[s]["atr_pct"].reindex(idx).to_numpy() for s in syms])
    S = np.column_stack([signals[s].reindex(idx).fillna(0).to_numpy() for s in syms])
    P = np.column_stack([(strength or signals)[s].reindex(idx).fillna(0).abs().to_numpy() for s in syms])
    n, m = C.shape
    cost = cfg.fee + cfg.slippage
    entry_cost = cfg.maker_fee if cfg.entry == "maker" else cost
    stop_mult = cfg.stop_atr * (np.sqrt(cfg.hold_bars) if cfg.stop_sqrt_h else 1.0)
    equity = cfg.initial
    curve = np.empty(n)
    pos = {}  # j → dict
    trades = []
    days = idx.floor("1D")
    day_start_eq, cur_day = equity, None
    for i in range(n):
        if days[i] != cur_day:
            cur_day, day_start_eq = days[i], equity
        # ۱) مدیریت پوزیشن‌های باز در کندل i
        for j in list(pos):
            p = pos[j]
            if i < p["i_in"]:
                continue
            side, stop = p["side"], p["stop"]
            exit_px = None
            reason = ""
            if i == p["i_in"]:
                pass  # ورود در باز شدن همین کندل؛ حد ضرر از همین کندل فعال است
            if side == 1 and L[i, j] <= stop:
                exit_px, reason = (min(O[i, j], stop) if i > p["i_in"] else stop), "stop"
            elif side == -1 and H[i, j] >= stop:
                exit_px, reason = (max(O[i, j], stop) if i > p["i_in"] else stop), "stop"
            elif i >= p["i_out"]:
                exit_px, reason = C[i, j], "time"
            if exit_px is not None and np.isfinite(exit_px):
                gross = side * (exit_px / p["entry"] - 1)
                pnl = p["notional"] * (gross - entry_cost - cost)
                equity += pnl
                trades.append({"sym": syms[j], "side": side, "t_in": idx[p["i_in"]], "t_out": idx[i],
                               "entry": p["entry"], "exit": exit_px, "ret": gross - entry_cost - cost, "pnl": pnl, "reason": reason,
                               "notional": p["notional"], "gross_ret": gross, "gross_pnl": p["notional"] * gross,
                               "cost_usd": p["notional"] * (entry_cost + cost)})
                del pos[j]
        curve[i] = equity + sum(p["notional"] * (p["side"] * (C[i, j] / p["entry"] - 1) - cost)
                                for j, p in pos.items() if i >= p["i_in"])
        # ۲) سیگنال‌های بسته شدن کندل i → ورود در باز شدن i+1
        if i + 1 >= n or equity <= 0:
            continue
        if equity < day_start_eq * (1 - cfg.daily_stop):
            continue
        free = cfg.max_positions - len(pos)
        if free <= 0:
            continue
        cand = [j for j in range(m) if S[i, j] != 0 and j not in pos and np.isfinite(A[i, j]) and A[i, j] > 0
                and np.isfinite(O[i + 1, j])]
        cand.sort(key=lambda j: -P[i, j])
        for j in cand[:free]:
            side = int(np.sign(S[i, j]))
            if cfg.entry == "maker":
                limit = C[i, j]
                touched = L[i + 1, j] < limit if side == 1 else H[i + 1, j] > limit
                if not touched:
                    continue  # سفارش لیمیت پر نشد
                entry = min(limit, O[i + 1, j]) if side == 1 else max(limit, O[i + 1, j])
            else:
                entry = O[i + 1, j]
            stop = entry * (1 - side * stop_mult * A[i, j])
            pos[j] = {"side": side, "entry": entry, "stop": stop, "i_in": i + 1, "i_out": i + cfg.hold_bars,
                      "notional": equity * cfg.alloc * cfg.leverage}
    return pd.Series(curve, index=idx, name="equity"), pd.DataFrame(trades)


def stats(curve: pd.Series, trades: pd.DataFrame, bars_per_year: float) -> dict:
    r = curve.pct_change().dropna()
    dd = (curve / curve.cummax() - 1).min()
    out = {
        "final": round(float(curve.iloc[-1]), 2),
        "return_pct": round(100 * (curve.iloc[-1] / curve.iloc[0] - 1), 2),
        "max_dd_pct": round(100 * float(dd), 2),
        "sharpe": round(float(r.mean() / r.std() * np.sqrt(bars_per_year)) if r.std() > 0 else 0.0, 2),
        "trades": int(len(trades)),
    }
    if len(trades):
        out |= {
            "win_rate_pct": round(100 * float((trades["ret"] > 0).mean()), 1),
            "avg_trade_bp": round(1e4 * float(trades["ret"].mean()), 1),
            "long_share_pct": round(100 * float((trades["side"] == 1).mean()), 1),
            "stops_pct": round(100 * float((trades["reason"] == "stop").mean()), 1),
        }
    return out


def cfg_dict(c: SimConfig) -> dict:
    return asdict(c)
