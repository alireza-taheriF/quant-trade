"""دفتر ثبت آزمایش‌ها (Trial Registry) با سقف سخت ۵۰ پیکربندی.

هر اجرای run_trial یک خط JSON در trials.jsonl می‌نویسد، با پیکربندی، هش آن، اثر انگشت داده، دوره
ارزیابی و معیارها. اجرای پنجاه‌ویکم خطا می‌دهد. تعداد کل آزمایش‌ها در Deflated Sharpe Ratio
استفاده می‌شود؛ پس آزمایشی که نتیجه بدی داد هم نباید حذف شود.
"""
from __future__ import annotations

import hashlib
import json
import math
import os
from datetime import datetime, timezone
from pathlib import Path

import numpy as np
from scipy.stats import norm

MAX_TRIALS = 50
DEFAULT_PATH = Path(__file__).with_name("trials.jsonl")


class TrialBudgetExceeded(RuntimeError):
    pass


def config_hash(cfg: dict) -> str:
    return hashlib.sha256(json.dumps(cfg, sort_keys=True).encode()).hexdigest()[:16]


def load(path: Path = DEFAULT_PATH) -> list[dict]:
    if not path.exists():
        return []
    return [json.loads(l) for l in path.read_text().splitlines() if l.strip()]


def record(entry: dict, path: Path = DEFAULT_PATH, cap: int = MAX_TRIALS) -> dict:
    trials = load(path)
    if len(trials) >= cap:
        raise TrialBudgetExceeded(f"trial budget of {cap} exhausted ({len(trials)} recorded)")
    entry = {"trial": len(trials) + 1, "recorded_at": datetime.now(timezone.utc).isoformat(timespec="seconds"), **entry}
    with path.open("a") as f:
        f.write(json.dumps(entry, ensure_ascii=False, default=float) + "\n")
        f.flush()
        os.fsync(f.fileno())
    return entry


def find(path: Path, **match) -> dict | None:
    """برای ادامه اجرا (resume): آزمایشی که قبلاً با همین مشخصات ثبت شده را برمی‌گرداند."""
    for t in load(path):
        if all(t.get(k) == v for k, v in match.items()):
            return t
    return None


def deflated_sharpe(daily_returns: np.ndarray, trial_sharpes: list[float]) -> dict:
    """Deflated Sharpe Ratio (Bailey & López de Prado, 2014) روی بازده روزانه (Sharpe غیرسالانه).

    SR0 = انتظار بیشینه Sharpe در N آزمایش مستقل با واریانس مشاهده‌شده Sharpeها.
    DSR = PSR(SR0) = Φ( (SR − SR0)·√(T−1) / √(1 − γ3·SR + (γ4−1)/4·SR²) ).
    """
    r = np.asarray(daily_returns, float)
    r = r[np.isfinite(r)]
    T = len(r)
    if T < 30 or r.std() == 0:
        return {"dsr": None, "sr": None, "sr0": None, "n_trials": len(trial_sharpes)}
    sr = r.mean() / r.std(ddof=1)
    g3 = float(((r - r.mean()) ** 3).mean() / r.std() ** 3)
    g4 = float(((r - r.mean()) ** 4).mean() / r.std() ** 4)
    N = max(1, len(trial_sharpes))
    var_sr = float(np.var(trial_sharpes, ddof=1)) if N > 1 else 0.0
    emc = 0.5772156649
    sr0 = math.sqrt(var_sr) * ((1 - emc) * norm.ppf(1 - 1 / N) + emc * norm.ppf(1 - 1 / (N * math.e))) if N > 1 else 0.0
    denom = math.sqrt(max(1e-12, 1 - g3 * sr + (g4 - 1) / 4 * sr ** 2))
    dsr = float(norm.cdf((sr - sr0) * math.sqrt(T - 1) / denom))
    return {"dsr": round(dsr, 4), "sr": round(float(sr), 5), "sr0": round(float(sr0), 5), "n_trials": N, "T_days": T}
