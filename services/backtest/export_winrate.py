"""جدول نرخ برد واقعی برای نمایش در محصول.

برای هر افق، جهت و بازه قدرت امتیاز: چند درصد سیگنال‌های واقعی ۱۲ ماه اخیر قبل از
حد ضرر به حد سود ۱ رسیدند، و از چند نمونه. خروجی هم در وب و هم در موتور خوانده می‌شود.

  python export_winrate.py --end 2026-11-01
"""
from __future__ import annotations

import argparse
import json
from dataclasses import replace
from pathlib import Path

import numpy as np
import pandas as pd

from wf.data import build_panel
from wf.simulate import CAL_BINS, Config, evaluate_signals

ROOT = Path(__file__).resolve().parents[2]
TARGETS = [ROOT / "apps" / "web" / "lib" / "winrate.json", ROOT / "services" / "quant-engine" / "engine" / "winrate.json"]

HORIZONS = {
    # افق کوتاه‌مدت: گام ۱ ATR روزانه، نتیجه تا ۳۰ کندل ۴ساعته (۵ روز)
    "SHORT_TERM": dict(cfg=Config(), horizon=30),
    # افق بلندمدت: گام ۲٫۲ ATR، نتیجه تا ۱۸۰ کندل (۳۰ روز)، وزن‌های بلندمدت
    "LONG_TERM": dict(
        cfg=Config(weights={"fundamental": 40, "technical": 25, "derivatives": 10, "news": 15, "sentiment": 10}, atr_mult=2.2),
        horizon=180,
    ),
}


def table(sig: pd.DataFrame) -> dict:
    res = sig[sig.outcome.notna()]
    out: dict = {"overall": {"win_rate": round(float(res.outcome.mean()) * 100, 1), "n": int(len(res))}, "bins": []}
    b = np.digitize(res.score_adj.clip(60, 100).to_numpy(), CAL_BINS) - 1
    for side, name in ((1, "LONG"), (-1, "SHORT")):
        for k in range(len(CAL_BINS) - 1):
            m = (res.side.to_numpy() == side) & (b == k)
            n = int(m.sum())
            out["bins"].append(
                {
                    "side": name,
                    "min_strength": CAL_BINS[k],
                    "max_strength": min(CAL_BINS[k + 1], 100.0),
                    "n": n,
                    "win_rate": round(float(res.outcome.to_numpy()[m].mean()) * 100, 1) if n else None,
                }
            )
    return out


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--end", default="2026-11-01")
    ap.add_argument("--days", type=int, default=365)
    a = ap.parse_args()
    end = pd.Timestamp(a.end, tz="UTC")
    start = end - pd.Timedelta(days=a.days)
    panel = build_panel("2022-01", "2026-10")
    data = {
        "method": "سهم سیگنال‌های واقعی که قبل از حد ضرر به حد سود ۱ رسیدند؛ یک نمونه در روز برای هر نماد جهان ۴۰تایی، کارمزد لحاظ نشده",
        "window": [str(start.date()), str(end.date())],
        "source": "Binance spot 4h + USDT-M funding + alternative.me Fear & Greed (services/backtest/export_winrate.py)",
        "horizons": {},
    }
    for h, spec in HORIZONS.items():
        sig = evaluate_signals(panel, spec["cfg"], start, end, horizon=spec["horizon"])
        data["horizons"][h] = table(sig)
        print(h, data["horizons"][h]["overall"])
    for t in TARGETS:
        t.write_text(json.dumps(data, ensure_ascii=False, indent=1), encoding="utf-8")
        print("wrote", t)


if __name__ == "__main__":
    main()
