"""فاز ۱ — بازاجرای همان تنظیمات قفل‌شده (frozen_intraday.json) با سناریوهای هزینه.

هیچ پارامتر مدل یا استراتژی عوض نمی‌شود؛ پیش‌بینی‌ها یک بار ساخته و در هر سناریو فقط
کارمزد و لغزش شبیه‌ساز تغییر می‌کند. سناریوها (هر طرف معامله):
- zero:      بدون هزینه (فقط برای جدا کردن سود ناخالص)
- original:  همان فرض گزارش قبلی — ورود Maker ۰٫۰۲٪، خروج Taker ۰٫۰۵٪ + لغزش ۰٫۰۲٪
- realistic: کارمزد ۰٫۱٪ + لغزش ۰٫۰۵٪ در ورود و خروج (۰٫۳٪ رفت‌وبرگشت)
- fee_only:  کارمزد ۰٫۱٪ هر طرف بدون لغزش (۰٫۲٪ رفت‌وبرگشت)

    python -m intraday.cost_audit --cache /path/to/static-klines/.klines-cache
"""
from __future__ import annotations

import argparse
import hashlib
import json
import sys
from dataclasses import replace
from pathlib import Path

import numpy as np
import pandas as pd

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from intraday.features import BAR, build  # noqa: E402
from intraday.model import ModelConfig, stack, to_signals, walk_forward  # noqa: E402
from intraday.sim import SimConfig, simulate, stats  # noqa: E402
from intraday.run import BARS_PER_YEAR  # noqa: E402
from pipeline.static_klines import load_panel  # noqa: E402

SCENARIOS = {
    "zero": dict(fee=0.0, slippage=0.0, maker_fee=0.0),
    "original": dict(fee=0.0005, slippage=0.0002, maker_fee=0.0002),
    "realistic": dict(fee=0.001, slippage=0.0005, maker_fee=0.0015),  # ورود لیمیت هم کارمزد ۰٫۱٪ + لغزش ۰٫۰۵٪
    "fee_only": dict(fee=0.001, slippage=0.0, maker_fee=0.001),
}


def metrics(curve: pd.Series, trades: pd.DataFrame, tf: str) -> dict:
    st = stats(curve, trades, BARS_PER_YEAR[tf])
    if len(trades):
        wins, losses = trades.loc[trades.pnl > 0, "pnl"].sum(), -trades.loc[trades.pnl < 0, "pnl"].sum()
        st["profit_factor"] = round(float(wins / losses), 3) if losses > 0 else None
        st["gross_pnl_usd"] = round(float(trades.gross_pnl.sum()), 2)
        st["costs_usd"] = round(float(trades.cost_usd.sum()), 2)
        st["net_pnl_usd"] = round(float(trades.pnl.sum()), 2)
        st["turnover_usd"] = round(float(trades.notional.sum()), 0)
    return st


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--cache", required=True)
    ap.add_argument("--config", default=str(Path(__file__).with_name("frozen_intraday.json")))
    ap.add_argument("--out", default=str(Path(__file__).resolve().parents[1] / "reports" / "cost_audit.json"))
    a = ap.parse_args()
    raw = Path(a.config).read_bytes()
    conf = json.loads(raw)
    start, end = pd.Timestamp(conf["holdout_start"], tz="UTC"), pd.Timestamp(conf["holdout_end"], tz="UTC")
    out = {"config_sha256": hashlib.sha256(raw).hexdigest(), "scenarios": SCENARIOS, "results": {}}
    for tf, c in conf["timeframes"].items():
        px = {s: d[d.index < end] for s, d in load_panel(a.cache, tf).items()}
        feats = {s: build(d, tf, px["BTCUSDT"]) for s, d in px.items()}
        mc = ModelConfig(**c["model"])
        pred = walk_forward(stack(feats, px, mc.hold_bars), str(start), str(end), mc, BAR[tf])
        sig, strength = to_signals(pred, mc, list(px))
        win = lambda d: d[(d.index >= start) & (d.index < end)]
        panel = {s: win(px[s].join(feats[s][["atr_pct"]])) for s in px}
        base = SimConfig(**c["sim"])
        out["results"][tf] = {}
        for name, costs in SCENARIOS.items():
            curve, trades = simulate(panel, {s: win(sig[s]) for s in px}, replace(base, **costs), {s: win(strength[s]) for s in px})
            out["results"][tf][name] = metrics(curve, trades, tf)
            print(tf, name, json.dumps(out["results"][tf][name]), flush=True)
    Path(a.out).write_text(json.dumps(out, ensure_ascii=False, indent=1))


if __name__ == "__main__":
    main()
