"""Triple-Barrier با حدود مبتنی بر نوسان و کف حد سود (اصلاح معمار فاز ۳).

برای کندل سیگنال t (تصمیم در بسته شدن t، ورود در باز شدن t+1):
    atr%   = ATR14(4h)[t] / close[t]
    TP%    = max(tp_atr × atr%, tp_floor)          پیش‌فرض: max(3.0 × ATR%, 3%)
    SL%    = TP% / rr                              پیش‌فرض rr = 2 → SL% = max(1.5 × ATR%, 1.5%)
    سد زمانی = H کندل (۱۲ تا ۴۸ ساعت)

تفسیر کف: وقتی کف ۳٪ فعال است، حد ضرر هم نصف حد سود می‌ماند (حداقل ۱٫۵٪) تا نسبت ۲:۱ همیشه حفظ شود
و آستانه اقتصادی نرخ برد (۴۸٫۳٪ برای لبه ۰٫۹٪) معتبر بماند.

برخورد: از کندل ورود (t+1) تا t+H. اگر در یک کندل هم سد بالا و هم پایین لمس شوند، اول حد ضرر
(بدبینانه). اگر قیمت باز شدن کندل از سد ضرر پایین‌تر باشد (گپ)، خروج در قیمت باز شدن.
برچسب = ۱ فقط اگر اول سد بالا لمس شود؛ حد ضرر و پایان زمان = ۰.
"""
from __future__ import annotations

from dataclasses import dataclass

import numpy as np
import pandas as pd


@dataclass(frozen=True)
class BarrierSpec:
    tp_atr: float = 3.0
    tp_floor: float = 0.03
    rr: float = 2.0
    horizon_bars: int = 12  # ۱۲ × ۴ ساعت = ۴۸ ساعت


def barrier_pcts(atr_pct: np.ndarray, spec: BarrierSpec) -> tuple[np.ndarray, np.ndarray]:
    tp = np.maximum(spec.tp_atr * atr_pct, spec.tp_floor)
    return tp, tp / spec.rr


def triple_barrier(df: pd.DataFrame, atr_pct: pd.Series, signal_idx: np.ndarray, spec: BarrierSpec) -> pd.DataFrame:
    """برای هر اندیس سیگنال (موقعیت در df): برچسب، بازده ناخالص، دلیل و زمان خروج."""
    O, H, L, C = (df[c].to_numpy(float) for c in ("open", "high", "low", "close"))
    A = atr_pct.to_numpy(float)
    n = len(df)
    out = []
    for t in signal_idx:
        i0 = t + 1
        if i0 >= n or not np.isfinite(A[t]) or A[t] <= 0:
            continue
        entry = O[i0]
        tp_pct, sl_pct = barrier_pcts(np.array([A[t]]), spec)
        tp, sl = entry * (1 + tp_pct[0]), entry * (1 - sl_pct[0])
        last = min(n - 1, t + spec.horizon_bars)
        label, exit_px, reason, j_exit = 0, np.nan, "TIMEOUT", last
        complete = t + spec.horizon_bars <= n - 1
        for j in range(i0, last + 1):
            if L[j] <= sl:
                exit_px, reason, j_exit = (min(O[j], sl) if j > i0 else sl), "SL", j
                break
            if H[j] >= tp:
                exit_px, reason, j_exit, label = (max(O[j], tp) if j > i0 else tp), "TP", j, 1
                break
        else:
            if not complete:
                continue  # سد زمانی هنوز نرسیده: برچسب نامعلوم → کنار گذاشته می‌شود
            exit_px = C[last]
        out.append({
            "t": df.index[t], "entry_time": df.index[i0], "exit_time": df.index[j_exit],
            "entry": entry, "exit": exit_px, "label": label, "reason": reason,
            "ret_gross": exit_px / entry - 1, "tp_pct": tp_pct[0], "sl_pct": sl_pct[0],
        })
    return pd.DataFrame(out)


def required_win_prob(tp_pct: np.ndarray, sl_pct: np.ndarray, target_gross_edge: float = 0.009) -> np.ndarray:
    """کمترین p که لبه ناخالص p·TP − (1−p)·SL ≥ هدف شود (ساده‌سازی: پایان زمان صفر فرض می‌شود)."""
    return (target_gross_edge + sl_pct) / (tp_pct + sl_pct)


def uniqueness_weights(start: pd.Series, end: pd.Series, index: pd.DatetimeIndex) -> np.ndarray:
    """وزن یکتایی برچسب (López de Prado): میانگین ۱/هم‌زمانی روی بازه زندگی هر برچسب."""
    pos_s = index.get_indexer(pd.DatetimeIndex(start))
    pos_e = index.get_indexer(pd.DatetimeIndex(end))
    conc = np.zeros(len(index) + 1)
    for a, b in zip(pos_s, pos_e):
        if a >= 0 and b >= 0:
            conc[a] += 1
            conc[b + 1] -= 1
    conc = np.cumsum(conc)[:-1]
    w = np.empty(len(pos_s))
    for k, (a, b) in enumerate(zip(pos_s, pos_e)):
        w[k] = np.mean(1.0 / np.maximum(conc[a:b + 1], 1)) if a >= 0 and b >= 0 else 1.0
    return w
