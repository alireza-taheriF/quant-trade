"""اجرای بک‌تست Walk-Forward در دو فاز جدا.

  python run.py dev    # توسعه و تنظیم: 2022-07-01 تا 2024-01-01 (داده 2024 خوانده نمی‌شود)
  python run.py test   # آزمون نهایی 2024 فقط با تنظیمات frozen.json، یک بار

پروتکل: هر تصمیم طراحی و هر عدد تنظیم فقط با خروجی فاز dev گرفته می‌شود. بعد
frozen.json کامیت می‌شود و فقط پس از آن فاز test اجرا می‌شود؛ هش frozen.json در گزارش
test ثبت می‌شود تا معلوم باشد تنظیمات بعد از دیدن نتیجه 2024 عوض نشده‌اند.
"""
from __future__ import annotations

import hashlib
import json
import sys
from dataclasses import asdict, replace
from pathlib import Path

import pandas as pd

from wf.data import build_panel, monthly_universe
from wf.report import benchmark, calibration, perf, signal_accuracy, trade_stats
from wf.simulate import Config, evaluate_signals, simulate

HERE = Path(__file__).resolve().parent
OUT = HERE / "reports"
DEV = ("2022-07-01", "2024-01-01")
TEST = ("2024-01-01", "2025-01-01")


def summarize(panel, res, start, end, sig_eval=None) -> dict:
    cfg = res["config"]
    eq = res["equity"]
    s, e = pd.Timestamp(start, tz="UTC"), pd.Timestamp(end, tz="UTC")
    out = {"config": cfg.name, **perf(eq, cfg.initial), **trade_stats(res["trades"]), "hwm_fees": res["fees_hwm"]}
    out["final_after_hwm_fees"] = out["final"] - res["fees_hwm"]
    if sig_eval is not None:
        out.update({f"sig_{k}": v for k, v in signal_accuracy(sig_eval, s, e).items()})
    return out


def run_dev() -> None:
    panel = build_panel("2022-01", "2023-12")  # فاز توسعه حتی داده ۲۰۲۴ را بارگذاری نمی‌کند
    start, end = DEV
    base = Config(name="v1")
    sig = evaluate_signals(panel, base, pd.Timestamp("2021-06-01", tz="UTC"), pd.Timestamp(end, tz="UTC"))
    rows = []
    grid = [base]
    for lt in (55.0, 60.0):
        for pm in (0.50, 0.55, 0.60):
            for rf in (False, True):
                grid.append(replace(base, name=f"v2_th{int(lt)}_p{int(pm*100)}_rf{int(rf)}", use_model=True, p_min=pm,
                                    regime_filter=rf, long_th=lt, short_th=100 - lt))
    for cfg in grid:
        s = sig if cfg.long_th == 60 else evaluate_signals(panel, cfg, pd.Timestamp("2021-06-01", tz="UTC"), pd.Timestamp(end, tz="UTC"))
        res = simulate(panel, cfg, start, end, signals=s if cfg.use_model else None)
        row = summarize(panel, res, start, end, s)
        rows.append(row)
        print(f"{cfg.name:26s} ret {row['return_pct']:7.1f}%  dd {row['max_dd_pct']:6.1f}%  sharpe {row['sharpe']:5.2f}  "
              f"trades {row.get('trades', 0):4d}  win {row.get('win_rate_pct', 0):5.1f}%  sig-hit {row['sig_hit_rate_pct']:5.1f}%")
    # کالیبراسیون «دقت واقعی» نسخه ۱ در دوره توسعه
    res1 = simulate(panel, base, start, end)
    d = res1["decisions"]
    OUT.mkdir(exist_ok=True)
    pd.DataFrame(rows).to_csv(OUT / "dev_grid.csv", index=False)
    print("\nsaved", OUT / "dev_grid.csv", "| v1 decisions:", len(d))


def run_test(frozen_name: str = "frozen.json", period: tuple[str, str] = TEST, panel_end: str = "2024-12", tag: str = "test") -> None:
    frozen_path = HERE / frozen_name
    frozen_raw = frozen_path.read_bytes()
    frozen = json.loads(frozen_raw)
    digest = hashlib.sha256(frozen_raw).hexdigest()
    panel = build_panel("2022-01", panel_end)
    start, end = period
    s, e = pd.Timestamp(start, tz="UTC"), pd.Timestamp(end, tz="UTC")
    results = {}
    OUT.mkdir(exist_ok=True)
    for spec in frozen["configs"]:
        cfg = Config(**spec)
        sig = evaluate_signals(panel, cfg, s - pd.Timedelta(days=cfg.train_days + 40), e)
        res = simulate(panel, cfg, start, end, signals=sig if cfg.use_model else None)
        row = summarize(panel, res, start, end, sig)
        results[cfg.name] = row
        res["equity"].rename("equity").to_csv(OUT / f"{tag}_equity_{cfg.name}.csv")
        res["trades"].to_csv(OUT / f"{tag}_trades_{cfg.name}.csv", index=False)
        # کالیبراسیون: «دقت واقعی» اعلام‌شده در برابر نرخ موفقیت واقعی
        tr = res["trades"]
        if not tr.empty:
            calibration(tr.conf, (tr.pnl > 0).astype(float)).to_csv(OUT / f"{tag}_calibration_trades_{cfg.name}.csv", index=False)
        print(json.dumps(row, ensure_ascii=False, default=float, indent=1))
    uni0 = monthly_universe(panel, s, 40)
    bench = {
        "BTC": benchmark(panel, ["BTC"], s, e, 10_000),
        "top10_equal": benchmark(panel, uni0[:10], s, e, 10_000),
    }
    for k, v in bench.items():
        v.rename(k).to_csv(OUT / f"{tag}_bench_{k}.csv")
        results[f"bench_{k}"] = perf(v, 10_000)
    results["_meta"] = {"frozen_sha256": digest, "period": period, "universe_start": uni0}
    (OUT / f"{tag}.json" if tag != "test" else OUT / "test_2024.json").write_text(json.dumps(results, ensure_ascii=False, default=float, indent=1), encoding="utf-8")
    print("bench", {k: round(results[f"bench_{k}"]["return_pct"], 1) for k in bench})


HOLDOUT = ("2025-01-01", "2026-11-01")


def run_holdout() -> None:
    """دور دوم: یک بار روی داده دست‌نخورده ۲۰۲۵-۰۱ تا ۲۰۲۶-۱۰ با frozen_round2.json."""
    run_test("frozen_round2.json", HOLDOUT, "2026-10", "holdout_2025_2026")


if __name__ == "__main__":
    {"dev": run_dev, "test": run_test, "holdout": run_holdout}[sys.argv[1]]()
