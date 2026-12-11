"""آیا تصمیم با پنجره N روزه داده (بدون نگه داشتن Parquet) دقیقاً همان تصمیم با کل تاریخچه است؟

    python -m alpha4.window_check --store ../data-pipeline/data/ohlcv --days 400 --start 2024-07-01 --end 2026-12-09

برای هر روز D: رژیم تأییدشده، اعضای یونیورس و سبد هدف (برای سبد خالی ۱٬۰۰۰ دلاری) با کل تاریخچه از ۲۰۲۰
و با فقط N روز آخر تا D−1 مقایسه می‌شوند.
"""
from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path

import numpy as np
import pandas as pd

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import alpha4  # noqa: E402,F401
from alpha3.data import Market, daily_universe  # noqa: E402
from alpha4 import live  # noqa: E402
from alpha4.rotation import Precomp, RotState, build_panel, decide_day  # noqa: E402
from pipeline.ohlcv_store import OhlcvStore  # noqa: E402


def decision(d1: dict, day: pd.Timestamp, spec: dict, cfg) -> tuple:
    idx = pd.date_range(min(d.index.min() for d in d1.values()), day, freq="1D")
    d1 = {s: d.reindex(idx) for s, d in d1.items()}
    u = spec["strategy"]["universe"]
    m = Market(d1, d1, daily_universe(d1, u["top_n"], u["min_volume_usd"], u["min_history_days"]))
    p = build_panel(m, spec["strategy"]["regime_confirm_days"])
    o = p.close.ffill().loc[day - pd.Timedelta(days=1)]
    for s in p.open.columns:
        p.open.loc[day, s] = o[s]
    _, info = decide_day(Precomp(p, cfg), cfg, day, o, 1000.0, {}, RotState(prev_on=False))
    members = tuple(sorted(p.universe.columns[p.universe.loc[day].to_numpy(bool)]))
    return bool(p.regime.loc[day]), members, {k: round(v, 10) for k, v in info.get("targets", {}).items()}


def main(argv=None) -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--store", required=True)
    ap.add_argument("--days", type=int, default=400)
    ap.add_argument("--start", default="2024-07-01")
    ap.add_argument("--end", default="2026-12-09")
    ap.add_argument("--step", type=int, default=1)
    a = ap.parse_args(argv)
    spec, _, cfg = live.load_spec()
    st = OhlcvStore(a.store, "binance")
    full = {s: st.read(s, "1d") for s in spec["strategy"]["symbols_frozen"]}
    full = {s: d[d.index >= pd.Timestamp(spec["strategy"]["universe"]["history_start"], tz="UTC")] for s, d in full.items() if len(d)}
    bad, n = [], 0
    for day in pd.date_range(a.start, a.end, freq=f"{a.step}D", tz="UTC", inclusive="left"):
        f = {s: d[d.index < day] for s, d in full.items()}
        f = {s: d for s, d in f.items() if len(d)}
        w0 = day - pd.Timedelta(days=a.days)
        w = {s: d[d.index >= w0] for s, d in f.items()}
        w = {s: d for s, d in w.items() if len(d)}
        A, B = decision(f, day, spec, cfg), decision(w, day, spec, cfg)
        n += 1
        if A != B:
            bad.append({"day": str(day.date()), "regime": [A[0], B[0]], "members_diff": sorted(set(A[1]) ^ set(B[1])),
                        "targets_equal": A[2] == B[2]})
    print(json.dumps({"window_days": a.days, "days_checked": n, "mismatches": len(bad), "first": bad[:5]}, ensure_ascii=False))
    return 0 if not bad else 1


if __name__ == "__main__":
    sys.exit(main())
