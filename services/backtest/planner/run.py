"""دو فاز جدا:

  python -m planner.run fit    # آموزش و کالیبراسیون فقط با داده تا پایان ۲۰۲۳؛ ذخیره مدل‌ها + هش
  python -m planner.run test   # فقط بعد از کامیت مدل‌ها: ۲۰۲۴، ۲۰۲۵ و پیوسته، هر کدام از ۱۰٬۰۰۰ دلار

در فاز fit هر ردیفی با تاریخ ۲۰۲۴ به بعد پیش از هر کاری حذف می‌شود (assert). فاز test هش
مدل‌ها را با manifest کامیت‌شده مقایسه می‌کند تا معلوم باشد بعد از دیدن نتیجه عوض نشده‌اند.
"""
from __future__ import annotations

import hashlib
import json
import pickle
import sys
from pathlib import Path

import pandas as pd

from research.daily import build_daily
from .dataset import build
from .forward import report, run
from .model import fit
from .plan import PlanConfig

HERE = Path(__file__).resolve().parent
MODELS = HERE / "models"
OUT = HERE.parent / "reports"
CUTOFF = pd.Timestamp("2024-01-01", tz="UTC")
HORIZONS = (1, 3, 7)


def phase_fit() -> None:
    df = build()
    df = df[(df.day < CUTOFF) & (df.resolve_time < CUTOFF)]
    assert df.day.max() < CUTOFF and df.resolve_time.max() < CUTOFF
    MODELS.mkdir(exist_ok=True)
    manifest = {"cutoff": str(CUTOFF.date()), "plan_config": PlanConfig().__dict__, "models": {}}
    for H in HORIZONS:
        m = fit(df, H)
        path = MODELS / f"frozen_H{H}.pkl"
        path.write_bytes(pickle.dumps(m))
        manifest["models"][H] = {"sha256": hashlib.sha256(path.read_bytes()).hexdigest(), "params": m.params, "rho": round(m.rho, 4),
                                 "hours_tp": m.hours_tp, "timeout_ret": m.timeout_ret, **m.calib_report}
        print(H, manifest["models"][H])
    (MODELS / "manifest.json").write_text(json.dumps(manifest, ensure_ascii=False, indent=1, default=str), encoding="utf-8")


def load(H: int):
    man = json.loads((MODELS / "manifest.json").read_text(encoding="utf-8"))
    path = MODELS / f"frozen_H{H}.pkl"
    assert hashlib.sha256(path.read_bytes()).hexdigest() == man["models"][str(H)]["sha256"], "model changed after freeze"
    return pickle.loads(path.read_bytes())


def phase_test() -> None:
    df = build()
    dd = build_daily("2020-01", "2025-12", top_n=80)
    # فاندینگ روزانه هر نماد با زمان پایان بازه (برای جمع‌زدن بین ورود و خروج)
    funding = pd.DataFrame(dd.funding, index=dd.days + pd.Timedelta(hours=28), columns=dd.symbols)
    results = {}
    for H in HORIZONS:
        m = load(H)
        for name, (a, b) in {"2024": ("2024-01-01", "2025-01-01"), "2025": ("2025-01-01", "2026-01-01"),
                             "2024_2025": ("2024-01-01", "2026-01-01")}.items():
            res = run(df, m, a, b, funding)
            results[f"H{H}_{name}"] = report(res, m)
            res["equity"].rename("equity").to_csv(OUT / f"planner_equity_H{H}_{name}.csv")
            res["trades"].to_csv(OUT / f"planner_trades_H{H}_{name}.csv", index=False)
            print(f"H{H} {name}", {k: v for k, v in results[f'H{H}_{name}'].items() if k != 'calibration'})
    (OUT / "planner_test_2024_2025.json").write_text(json.dumps(results, ensure_ascii=False, indent=1, default=str), encoding="utf-8")


if __name__ == "__main__":
    {"fit": phase_fit, "test": phase_test}[sys.argv[1]]()
