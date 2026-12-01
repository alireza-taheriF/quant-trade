"""مدل احتمال: برای هر افق یک GBM سه‌کلاسه (حد سود اول / حد ضرر اول / هیچ‌کدام تا پایان افق).

جداسازی زمانی سخت‌گیرانه:
- آموزش: تصمیم‌های 2020-07-01 تا 2022-12-31 که نتیجه‌شان قبل از 2023-01-01 معلوم شده.
- کالیبراسیون و انتخاب تنظیمات: فقط سال ۲۰۲۳ (نتیجه معلوم قبل از 2024-01-01).
- هیچ ردیفی از ۲۰۲۴ به بعد در هیچ مرحله‌ای خوانده نمی‌شود.
"""
from __future__ import annotations

from dataclasses import dataclass, field

import numpy as np
import pandas as pd
from sklearn.ensemble import HistGradientBoostingClassifier
from sklearn.isotonic import IsotonicRegression
from sklearn.metrics import log_loss

from .dataset import FEATURES

TRAIN = ("2020-07-01", "2023-01-01")
CALIB = ("2023-01-01", "2024-01-01")
CLASSES = (0, 1, 2)  # SL، TP، TIMEOUT


def _slice(df: pd.DataFrame, a: str, b: str) -> pd.DataFrame:
    ta, tb = pd.Timestamp(a, tz="UTC"), pd.Timestamp(b, tz="UTC")
    return df[(df.day >= ta) & (df.day < tb) & (df.resolve_time < tb)]


@dataclass
class HorizonModel:
    H: int
    gbm: HistGradientBoostingClassifier
    iso: dict  # کلاس → IsotonicRegression
    timeout_ret: dict  # side → میانگین بازده وقتی تا پایان افق هیچ‌کدام نخورده
    hours_tp: dict  # چندک‌های ساعت رسیدن به حد سود
    rho: float  # همبستگی نتیجه معاملات هم‌روز (عامل بازار)
    params: dict = field(default_factory=dict)
    calib_report: dict = field(default_factory=dict)

    def proba(self, X: pd.DataFrame) -> np.ndarray:
        raw = self.gbm.predict_proba(X[FEATURES])
        cal = np.column_stack([self.iso[k].predict(raw[:, k]) for k in CLASSES])
        cal = np.clip(cal, 1e-4, None)
        return cal / cal.sum(axis=1, keepdims=True)


def estimate_rho(df: pd.DataFrame) -> float:
    """همبستگی درون‌روز نتیجه‌ها (رسیدن به حد سود) با تحلیل واریانس؛ برای شبیه‌سازی توزیع سرمایه."""
    y = (df.outcome == 1).astype(float)
    g = df.assign(y=y).groupby(["day", "side"]).y
    m, n = g.mean(), g.size()
    p = y.mean()
    between = float(((m - p) ** 2 * n).sum() / max(1, len(m) - 1))
    within = float(g.var(ddof=1).fillna(0).mul(n - 1).sum() / max(1, (n - 1).sum()))
    k0 = float(n.mean())
    return max(0.0, min(0.9, (between - within) / (between + (k0 - 1) * within)))


def fit(df: pd.DataFrame, H: int, grid: list[dict] | None = None) -> HorizonModel:
    d = df[df.H == H]
    tr, ca = _slice(d, *TRAIN), _slice(d, *CALIB)
    grid = grid or [
        {"max_depth": 3, "learning_rate": 0.05, "max_iter": 300, "min_samples_leaf": 400},
        {"max_depth": 5, "learning_rate": 0.05, "max_iter": 300, "min_samples_leaf": 400},
        {"max_depth": 3, "learning_rate": 0.03, "max_iter": 600, "min_samples_leaf": 1000},
    ]
    best, best_ll = None, np.inf
    for g in grid:
        m = HistGradientBoostingClassifier(l2_regularization=1.0, random_state=0, **g).fit(tr[FEATURES], tr.outcome)
        ll = log_loss(ca.outcome, m.predict_proba(ca[FEATURES]), labels=list(CLASSES))
        if ll < best_ll:
            best, best_ll, bp = m, ll, g
    raw = best.predict_proba(ca[FEATURES])
    iso = {k: IsotonicRegression(out_of_bounds="clip", y_min=0, y_max=1).fit(raw[:, k], (ca.outcome == k).astype(float)) for k in CLASSES}
    to = tr[tr.outcome == 2]
    hm = HorizonModel(
        H=H,
        gbm=best,
        iso=iso,
        timeout_ret={s: float(to[to.side == s].ret.mean()) for s in (1, -1)},
        hours_tp={q: float(tr[tr.outcome == 1].hours.quantile(q)) for q in (0.25, 0.5, 0.75)},
        rho=estimate_rho(tr),
        params=bp,
    )
    base = (ca.outcome == 1).mean()
    pc = hm.proba(ca)
    hm.calib_report = {
        "n_train": int(len(tr)),
        "n_calib": int(len(ca)),
        "logloss_calib_raw": round(best_ll, 4),
        "logloss_baseline": round(log_loss(ca.outcome, np.tile(tr.outcome.value_counts(normalize=True).sort_index().to_numpy(), (len(ca), 1)), labels=list(CLASSES)), 4),
        "tp_rate_calib": round(float(base), 4),
    }
    return hm
