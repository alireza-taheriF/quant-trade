"""بک‌تست کور یک‌ساله درون‌روزی با ۱۰٬۰۰۰ دلار.

    python -m intraday.run --cache /path/to/static-klines/.klines-cache --config intraday/frozen_intraday.json

پروتکل:
- همه تصمیم‌های طراحی (ویژگی‌ها، افق نگه‌داری، آستانه، long/short، فیلتر شوک) فقط روی داده
  قبل از HOLDOUT_START گرفته و در frozen_intraday.json کامیت شده‌اند. هش SHA-256 همان فایل در
  گزارش ثبت می‌شود.
- در دوره آزمون مدل ماهانه دوباره آموزش می‌بیند ولی فقط با کندل‌هایی که برچسبشان قبل از شروع
  همان ماه کامل شده (همان کاری که سیستم زنده می‌کند). هیچ پارامتری با دیدن نتیجه آزمون عوض نمی‌شود.
- هر تایم‌فریم (۱۵ دقیقه، ۳۰ دقیقه، ۱ ساعت) جدا با ۱۰٬۰۰۰ دلار شروع می‌کند.
- مقایسه: نگه‌داری BTC و نگه‌داری سبد برابر ۱۰ کوین در همان یک سال.
"""
from __future__ import annotations

import argparse
import hashlib
import json
import sys
from pathlib import Path

import numpy as np
import pandas as pd

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from intraday.features import BAR, build  # noqa: E402
from intraday.model import ModelConfig, stack, to_signals, walk_forward  # noqa: E402
from intraday.sim import SimConfig, simulate, stats  # noqa: E402
from pipeline.static_klines import load_panel  # noqa: E402

BARS_PER_YEAR = {"15m": 35040, "30m": 17520, "1h": 8760}


def run_tf(cache: str, tf: str, cfg: dict, start: pd.Timestamp, end: pd.Timestamp, out_dir: Path) -> dict:
    px = load_panel(cache, tf)
    px = {s: d[d.index < end] for s, d in px.items()}
    btc = px["BTCUSDT"]
    feats = {s: build(d, tf, btc) for s, d in px.items()}
    mc = ModelConfig(**cfg["model"])
    sc = SimConfig(**cfg["sim"])
    data = stack(feats, px, mc.hold_bars)
    pred = walk_forward(data, str(start), str(end), mc, BAR[tf])
    sig, strength = to_signals(pred, mc, list(px))
    win = lambda d: d[(d.index >= start) & (d.index < end)]
    panel = {s: win(px[s].join(feats[s][["atr_pct"]])) for s in px}
    curve, trades = simulate(panel, {s: win(sig[s]) for s in px}, sc, {s: win(strength[s]) for s in px})
    st = stats(curve, trades, BARS_PER_YEAR[tf])
    # معیارهای مقایسه
    closes = pd.DataFrame({s: win(px[s])["close"] for s in px})
    btc_hold = 10_000 * closes["BTCUSDT"] / closes["BTCUSDT"].iloc[0]
    basket = 10_000 * (closes / closes.iloc[0]).mean(axis=1)
    st["btc_hold_final"] = round(float(btc_hold.iloc[-1]), 2)
    st["basket_hold_final"] = round(float(basket.iloc[-1]), 2)
    if len(trades):
        trades["month"] = trades["t_out"].dt.strftime("%Y-%m")
        st["monthly_pnl"] = {k: round(float(v), 2) for k, v in trades.groupby("month")["pnl"].sum().items()}
        st["by_symbol_pnl"] = {k: round(float(v), 2) for k, v in trades.groupby("sym")["pnl"].sum().items()}
        # جلسه ورود: آسیا (۰۰–۰۸ UTC)، اروپا (۰۸–۱۳)، آمریکا (۱۳–۲۱)، شب (۲۱–۲۴)
        h = trades["t_in"].dt.hour
        sess = np.select([h < 8, h < 13, h < 21], ["asia", "europe", "us"], "late")
        st["by_session"] = {k: {"trades": int(len(g)), "pnl": round(float(g["pnl"].sum()), 2),
                                "win_rate_pct": round(100 * float((g["ret"] > 0).mean()), 1)}
                            for k, g in trades.assign(session=sess).groupby("session")}
    out_dir.mkdir(parents=True, exist_ok=True)
    pd.DataFrame({"strategy": curve, "btc_hold": btc_hold.reindex(curve.index), "basket_hold": basket.reindex(curve.index)}) \
        .resample("1D").last().to_csv(out_dir / f"holdout_intraday_{tf}_equity.csv")
    trades.to_csv(out_dir / f"holdout_intraday_{tf}_trades.csv", index=False)
    return st


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--cache", required=True)
    ap.add_argument("--config", default=str(Path(__file__).with_name("frozen_intraday.json")))
    ap.add_argument("--out", default=str(Path(__file__).resolve().parents[1] / "reports"))
    ap.add_argument("--tf", nargs="*", default=None)
    a = ap.parse_args()
    raw = Path(a.config).read_bytes()
    conf = json.loads(raw)
    start, end = pd.Timestamp(conf["holdout_start"], tz="UTC"), pd.Timestamp(conf["holdout_end"], tz="UTC")
    report = {"config_sha256": hashlib.sha256(raw).hexdigest(), "holdout_start": str(start), "holdout_end": str(end), "results": {}}
    for tf in a.tf or list(conf["timeframes"]):
        report["results"][tf] = run_tf(a.cache, tf, conf["timeframes"][tf], start, end, Path(a.out))
        print(tf, json.dumps({k: v for k, v in report["results"][tf].items() if not isinstance(v, dict)}), flush=True)
    Path(a.out, "holdout_intraday.json").write_text(json.dumps(report, ensure_ascii=False, indent=1))


if __name__ == "__main__":
    main()
