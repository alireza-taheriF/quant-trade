"""منوی کامل استراتژی‌ها → سری بازده خالص روزانه هر کدام (بعد از کارمزد، لغزش، فاندینگ)."""
from __future__ import annotations

import itertools

import numpy as np
import pandas as pd

from .daily import COST, Daily, backtest, build_daily
from . import strategies as S


def basis_returns(dd: Daily, k: int = 5, perp_lev: float = 3.0, min_rate: float = 0.0) -> np.ndarray:
    """کری پوشش‌داده (خرید اسپات + فروش پرپ همان کوین). قیمت خنثی می‌شود؛ سود = فاندینگ دریافتی.
    سرمایه لازم برای هر ۱ دلار: ۱ اسپات + 1/perp_lev مارجین پرپ. انتخاب فقط با فاندینگ معلوم لحظه تصمیم."""
    D, Sn = dd.close.shape
    out = np.zeros(D)
    prev = np.zeros(Sn)
    cap = 1.0 / (1.0 + 1.0 / perp_lev)
    for i in range(D):
        f = dd.funding_now[i]
        ok = dd.in_universe[i] & dd.has_futures & np.isfinite(f) & (f > min_rate)
        h = np.zeros(Sn)
        if ok.any():
            idx = np.where(ok)[0]
            top = idx[np.argsort(f[idx])[-k:]]
            h[top] = cap / len(top)
        turnover = np.abs(h - prev).sum() * 2  # دو پایه
        out[i] = (h * dd.funding[i]).sum() - turnover * COST
        prev = h
    return out


def series(dd: Daily, W: np.ndarray) -> np.ndarray:
    r = backtest(dd, W, str(dd.days[0].date()), "2027-01-01")["curve"]
    s = r.pct_change().fillna(r.iloc[0] / 10_000 - 1).reindex(dd.days).fillna(0).to_numpy()
    return s


def build_menu(dd: Daily) -> pd.DataFrame:
    cols: dict[str, np.ndarray] = {}
    btc = np.zeros_like(dd.close)
    btc[:, dd.symbols.index("BTC")] = 1.0
    cols["btc_hold"] = series(dd, btc)
    for L in (20, 50, 100, 200):
        for short in (False, True):
            cols[f"btcTrend_L{L}_s{int(short)}"] = series(dd, S.btc_trend(dd, L, allow_short=short))
    for L in (7, 14, 30, 60, 90):
        for short in (False, True):
            cols[f"tsmom_L{L}_s{int(short)}"] = series(dd, S.tsmom(dd, L, allow_short=short))
    for L, k in itertools.product((3, 7, 14, 30, 60), (3, 5, 8)):
        cols[f"xsmom_L{L}_k{k}"] = series(dd, S.xsmom(dd, L, k))
        cols[f"xsrev_L{L}_k{k}"] = series(dd, -S.xsmom(dd, L, k, skip=0) * np.where(dd.has_futures, 1, 0))
    for k in (3, 5, 8):
        cols[f"carry_k{k}"] = series(dd, S.carry(dd, k))
        cols[f"basis_k{k}"] = basis_returns(dd, k)
    return pd.DataFrame(cols, index=dd.days)


if __name__ == "__main__":
    dd = build_daily()
    m = build_menu(dd)
    m.to_pickle("reports/menu_returns.pkl")
    print(m.shape)
