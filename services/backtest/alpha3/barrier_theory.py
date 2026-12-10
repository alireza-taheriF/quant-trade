"""نرخ پایه «اول حد سود» در بازار بدون لبه (گام تصادفی بدون رانش) — بدون استفاده از داده واقعی.

برای طراحی پیش‌ثبت ۳B: اگر قیمت هیچ رانشی نداشته باشد، Triple-Barrier با نسبت ۲:۱ حداکثر به چه نرخی
می‌رسد، و آستانه اقتصادی (لبه ناخالص ≥ ۰٫۹٪) چقدر نرخ برد لازم دارد؟ فاصله این دو، همان لبه‌ای است که
قاعده اولیه یا مدل باید واقعاً پیدا کنند.

کندل ۴ ساعته با ۴۸ گام درون‌کندلی ساخته می‌شود تا high/low واقعی باشد؛ نوسان طوری تنظیم می‌شود که
ATR(14) درصدی برابر atr_pct شود. قاعده‌های سد همان labels.py است (اول حد ضرر در کندل مبهم).

    python -m alpha3.barrier_theory
"""
from __future__ import annotations

import numpy as np

from .labels import BarrierSpec, barrier_pcts, required_win_prob


def simulate_base_rate(atr_pct: float, spec: BarrierSpec, n: int = 20_000, steps: int = 48, seed: int = 0) -> dict:
    rng = np.random.default_rng(seed)

    sigma_bar = atr_pct / 1.45  # کالیبره: ATR(14) اندازه‌گیری‌شده روی کندل‌های مصنوعی ≈ atr_pct (خطا < ۲٪)
    sig_step = sigma_bar / np.sqrt(steps)
    tp_pct, sl_pct = (x[0] for x in barrier_pcts(np.array([atr_pct]), spec))
    tp_l, sl_l = np.log1p(tp_pct), np.log1p(-sl_pct)
    H = spec.horizon_bars
    hits_tp = hits_sl = 0
    rets = np.empty(n)
    path = rng.normal(0, sig_step, size=(n, H * steps)).cumsum(axis=1)
    bars = path.reshape(n, H, steps)
    hi, lo = bars.max(axis=2), bars.min(axis=2)
    for i in range(n):
        sl_hit = lo[i] <= sl_l
        tp_hit = hi[i] >= tp_l
        j_sl = np.argmax(sl_hit) if sl_hit.any() else H
        j_tp = np.argmax(tp_hit) if tp_hit.any() else H
        if j_sl <= j_tp and j_sl < H:      # هم‌کندل → اول حد ضرر
            hits_sl += 1
            rets[i] = -sl_pct
        elif j_tp < H:
            hits_tp += 1
            rets[i] = tp_pct
        else:
            rets[i] = np.expm1(bars[i, -1, -1])
    return {
        "atr_pct": atr_pct, "tp_pct": round(100 * tp_pct, 2), "sl_pct": round(100 * sl_pct, 2), "horizon_bars": H,
        "base_rate_tp_first": round(hits_tp / n, 3), "sl_first": round(hits_sl / n, 3),
        "timeout": round(1 - (hits_tp + hits_sl) / n, 3), "mean_gross_ret_pct": round(100 * rets.mean(), 3),
        "required_p_0.9pct": round(float(required_win_prob(np.array([tp_pct]), np.array([sl_pct]))[0]), 3),
    }


def table(atrs=(0.012, 0.025), horizons=(12, 30, 60), tp_atrs=(2.0, 3.0, 4.5)) -> list[dict]:
    out = []
    for a in atrs:
        for k in tp_atrs:
            for h in horizons:
                out.append({"tp_atr": k, **simulate_base_rate(a, BarrierSpec(tp_atr=k, horizon_bars=h))})
    return out


if __name__ == "__main__":
    import json

    for row in table():
        print(json.dumps(row))
