"""نتیجه ربات روند با همان کد موتور (services/quant-engine/engine/trend.py) روی داده واقعی؛
خروجی برای وب: apps/web/lib/trendbot.json"""
import json
import sys
from pathlib import Path

import numpy as np
import pandas as pd

ROOT = Path(__file__).resolve().parents[3]
sys.path.insert(0, str(ROOT / "services" / "quant-engine"))
from engine.trend import LOOKBACKS, MAX_LEVERAGE, TARGET_VOL, trend_weights_history  # noqa: E402
from research.daily import backtest, build_daily  # noqa: E402

dd = build_daily()
jb, je = dd.symbols.index("BTC"), dd.symbols.index("ETH")
w = trend_weights_history(dd.close[:, jb], dd.close[:, je])
W = np.zeros_like(dd.close)
W[:, jb], W[:, je] = w[:, 0], w[:, 1]
bh = np.zeros_like(dd.close)
bh[:, jb] = 1.0

years = []
for y in range(2021, 2027):
    a, b = f"{y}-01-01", (f"{y + 1}-01-01" if y < 2026 else "2026-11-01")
    r, h = backtest(dd, W, a, b), backtest(dd, bh, a, b)
    years.append({"year": y, "partial": y == 2026, "final": round(r["final"]), "max_dd_pct": round(r["mdd_pct"], 1),
                  "sharpe": round(r["sharpe"], 2), "btc_hold_final": round(h["final"])})
full, fullbh = backtest(dd, W, "2021-01-01", "2026-11-01"), backtest(dd, bh, "2021-01-01", "2026-11-01")
weekly = full["curve"].resample("W").last()
bhw = fullbh["curve"].resample("W").last()
g = np.abs(w).sum(axis=1)
out = {
    "name": "ربات روند BTC/ETH",
    "rule": {"lookbacks": list(LOOKBACKS), "target_vol": TARGET_VOL, "max_leverage": MAX_LEVERAGE},
    "costs": "کارمزد taker ۰٫۰۵٪ + لغزش ۰٫۰۵٪ هر طرف، فاندینگ واقعی روی شورت و لانگ بالای ۱ برابر، اجرا ۴ ساعت بعد از تصمیم",
    "data": "Binance spot + USDT-M funding، روزانه 2020-01 تا 2026-10",
    "years": years,
    "compounded": {"final": round(full["final"]), "max_dd_pct": round(full["mdd_pct"], 1), "sharpe": round(full["sharpe"], 2),
                   "btc_hold_final": round(fullbh["final"])},
    "leverage": {"median": round(float(np.median(g[g > 0])), 2), "p95": round(float(np.percentile(g[g > 0], 95)), 2)},
    "curve": {"dates": [d.strftime("%Y-%m-%d") for d in weekly.index], "bot": [round(v) for v in weekly], "btc": [round(v) for v in bhw.reindex(weekly.index)]},
}
(ROOT / "apps" / "web" / "lib" / "trendbot.json").write_text(json.dumps(out, ensure_ascii=False), encoding="utf-8")
print(json.dumps({k: out[k] for k in ("years", "compounded", "leverage")}, ensure_ascii=False, indent=1))
