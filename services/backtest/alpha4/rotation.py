"""شبیه‌ساز چرخش مومنتوم مقطعی (فاز ۴). روزانه، فقط لانگ اسپات، بدون مدل.

زمان‌بندی (point-in-time): هر تصمیم برای روز D فقط از داده تا بسته شدن روز D−1 ساخته می‌شود
و در قیمت باز شدن روز D اجرا می‌شود.

  ۱. رژیم (همان فیلتر سه‌شرطی فاز ۳، ردیف D): خاموش → فروش همه در باز شدن D و ماندن ۱۰۰٪ نقد.
  ۲. حد ضرر متحرک: اگر بسته شدن D−1 < بیشینه بسته شدن از ورود − m×ATR14(D−1) → فروش در باز شدن D؛
     نماد تا Rebalance بعدی کنار می‌ماند.
  ۳. Rebalance: هر R روز از شروع دوره، و نیز روزی که رژیم از خاموش به روشن می‌رود (شمارنده از نو).
     امتیاز = بازده لگاریتمی L روزه / (انحراف معیار بازده روزانه L روزه × √L).
     فقط نمادهای یونیورس روز D با امتیاز > ۰ (مومنتوم مطلق)؛ Top-K؛ وزن معکوس نوسان با سقف 2/K؛
     جای خالی (کمتر از K نماد مثبت) نقد می‌ماند. معاملاتی که تغییر وزنشان کمتر از band است انجام نمی‌شوند.
  ۴. هزینه هر طرف = fee + slippage روی حجم معامله.

«معامله» برای معیارها = یک دوره نگهداری یک نماد (از اولین خرید تا فروش کامل)، با همه خرید/فروش‌های
Rebalance بینش. لبه ناخالص = سود ناخالص ÷ مجموع حجم خرید آن دوره.
"""
from __future__ import annotations

from dataclasses import asdict, dataclass

import numpy as np
import pandas as pd

from alpha3.data import Market
from alpha3.regime import regime_daily


@dataclass(frozen=True)
class RotConfig:
    lookback: int = 30            # روز
    rebalance: int = 7            # روز
    top_k: int = 5
    weighting: str = "inverse_vol"
    cap_mult: float = 2.0         # سقف وزن هر نماد = cap_mult / K
    abs_momentum: bool = True     # فقط امتیاز > ۰
    trail_atr: float = 3.0        # حد ضرر متحرک: m × ATR14 روزانه زیر بیشینه بسته شدن از ورود
    atr_len: int = 14
    band: float = 0.02            # تغییر وزن کمتر از ۲٪ سرمایه معامله نمی‌شود
    fee: float = 0.001
    slippage: float = 0.0005
    initial: float = 10_000.0
    # فاز ۵ — فقط اندازه پوزیشن (پیش‌فرض‌ها رفتار فاز ۴ را دقیقاً حفظ می‌کنند)
    target_vol: float | None = None   # نوسان سالانه هدف سبد؛ None = بدون مقیاس‌دهی
    vol_window: int = 20              # روزهای گذشته برای ماتریس کوواریانس (تا D−1)
    max_exposure: float = 1.0         # سقف درگیری سرمایه
    btc_core: float = 0.0             # سهم ثابت BTC از سبد وقتی رژیم روشن است (بقیه = چرخش)

    @property
    def cost(self) -> float:
        return self.fee + self.slippage


@dataclass
class Panel:
    """ماتریس‌های روزانه هم‌تراز (ایندکس روز، ستون نماد)."""
    open: pd.DataFrame
    high: pd.DataFrame
    low: pd.DataFrame
    close: pd.DataFrame
    universe: pd.DataFrame
    regime: pd.Series


def confirm_regime(raw: pd.Series, days: int) -> pd.Series:
    """هیسترزیس: وضعیت رژیم فقط وقتی عوض می‌شود که سیگنال خام `days` روز پشت سر هم در وضعیت جدید باشد.
    ردیف D خام فقط از داده تا D−1 ساخته شده، پس خروجی هم point-in-time است. days=1 یعنی بدون تغییر."""
    state, run, out = False, 0, []
    for v in raw.to_numpy(bool):
        run = run + 1 if v != state else 0
        if run >= days:
            state, run = v, 0
        out.append(state)
    return pd.Series(out, index=raw.index)


def build_panel(m: Market, regime_confirm_days: int = 1) -> Panel:
    idx = m.universe.index
    f = lambda col: pd.DataFrame({s: d[col].reindex(idx) for s, d in m.d1.items()})
    raw = regime_daily(m.d1, m.universe, m.btc)["on"].reindex(idx).fillna(False).astype(bool)
    reg = confirm_regime(raw, regime_confirm_days)
    return Panel(f("open"), f("high"), f("low"), f("close"), m.universe.reindex(columns=list(m.d1)).fillna(False).astype(bool), reg)


def signals(p: Panel, cfg: RotConfig) -> tuple[pd.DataFrame, pd.DataFrame, pd.DataFrame]:
    """امتیاز، نوسان و ATR — ردیف D فقط از بسته شدن‌های تا D−1 (shift 1)."""
    lr = np.log(p.close).diff()
    L = cfg.lookback
    mom = np.log(p.close / p.close.shift(L))
    vol = lr.rolling(L, min_periods=L).std()
    score = mom / (vol * np.sqrt(L))
    prev_c = p.close.shift(1)
    tr = pd.concat([(p.high - p.low), (p.high - prev_c).abs(), (p.low - prev_c).abs()]).groupby(level=0).max()
    atr = tr.rolling(cfg.atr_len, min_periods=cfg.atr_len).mean()
    return score.shift(1), vol.shift(1), atr.shift(1)


def target_weights(score: pd.Series, vol: pd.Series, members: pd.Series, cfg: RotConfig) -> pd.Series:
    s = score[members & score.notna() & vol.notna() & (vol > 0)]
    if cfg.abs_momentum:
        s = s[s > 0]
    if s.empty:
        return pd.Series(dtype=float)
    top = s.sort_values(ascending=False, kind="mergesort").index[: cfg.top_k]   # تساوی: ترتیب پایدار
    if cfg.weighting == "inverse_vol":
        w = 1.0 / vol[top]
    else:
        w = pd.Series(1.0, index=top)
    w = w / w.sum() * min(1.0, len(top) / cfg.top_k)     # کمتر از K نماد → بقیه نقد
    cap = cfg.cap_mult / cfg.top_k
    for _ in range(20):                                    # سقف وزن با توزیع دوباره مازاد
        over = w > cap + 1e-12
        if not over.any():
            break
        excess = float((w[over] - cap).sum())
        w[over] = cap
        free = ~over & (w < cap)
        if not free.any():
            break
        w[free] += excess * w[free] / w[free].sum()
    return w


def combine_core(w: pd.Series, cfg: RotConfig, btc: str = "BTC") -> pd.Series:
    """سبد ترکیبی: btc_core در BTC + (1 − btc_core) × وزن‌های چرخش. BTC تکراری جمع می‌شود."""
    if cfg.btc_core <= 0:
        return w
    out = w * (1 - cfg.btc_core)
    out.loc[btc] = out.get(btc, 0.0) + cfg.btc_core
    return out


def vol_scale(w: pd.Series, lr_window: pd.DataFrame, cfg: RotConfig) -> tuple[float, float]:
    """ضریب مقیاس k = min(1, هدف نوسان ÷ نوسان پیش‌بین سبد) — فقط کاهش؛ هیچ‌وقت درگیری را از وزن‌های
    سیگنال (و سقف max_exposure) بالاتر نمی‌برد. نوسان پیش‌بین = √(wᵀ Σ w × 365) با Σ از بازده لگاریتمی
    روزانه vol_window روز تا بسته شدن D−1 (روز بدون داده = بازده صفر)."""
    if w.empty or cfg.target_vol is None:
        return 1.0, float("nan")
    r = lr_window.reindex(columns=w.index).fillna(0.0)
    cov = r.cov().to_numpy() * 365
    sig = float(np.sqrt(max(w.to_numpy() @ cov @ w.to_numpy(), 0.0)))
    k = min(1.0, cfg.max_exposure / max(float(w.sum()), 1e-12))
    if sig > 0:
        k = min(k, cfg.target_vol / sig)
    return k, sig


def simulate(p: Panel, cfg: RotConfig, start: str, end: str, *, exclude: set[str] | None = None,
             only: set[str] | None = None) -> dict:
    a, b = pd.Timestamp(start, tz="UTC"), pd.Timestamp(end, tz="UTC")
    days = p.close.index[(p.close.index >= a) & (p.close.index < b)]
    members_all = p.universe.copy()
    if exclude:
        members_all.loc[:, [c for c in members_all.columns if c in exclude]] = False
    if only is not None:
        members_all.loc[:, [c for c in members_all.columns if c not in only]] = False
    score, vol, atr = signals(p, cfg)
    px_open, px_close = p.open.ffill(), p.close.ffill()
    prev_close = px_close.shift(1)
    logret = np.log(p.close).diff()
    scales = []

    cash = cfg.initial
    units: dict[str, float] = {}
    ep: dict[str, dict] = {}
    peak: dict[str, float] = {}
    episodes, eq, fees_total, turnover = [], [], 0.0, 0.0
    last_reb, prev_on, stopped = None, False, set()

    def trade(sym: str, d, qty: float, price: float):
        nonlocal cash, fees_total, turnover
        notional = abs(qty) * price
        fee = notional * cfg.cost
        cash -= qty * price + fee
        fees_total += fee
        turnover += notional
        e = ep.setdefault(sym, {"sym": sym, "entry_time": d, "buy_notional": 0.0, "gross_flow": 0.0, "fees": 0.0})
        e["gross_flow"] -= qty * price
        e["fees"] += fee
        if qty > 0:
            e["buy_notional"] += notional
        units[sym] = units.get(sym, 0.0) + qty
        if units[sym] <= 1e-12:
            units.pop(sym)
            peak.pop(sym, None)
            done = ep.pop(sym)
            done |= {"exit_time": d, "pnl_gross": done["gross_flow"], "pnl": done["gross_flow"] - done["fees"]}
            done["ret_gross"] = done["pnl_gross"] / done["buy_notional"]
            done["net_ret"] = done["pnl"] / done["buy_notional"]
            episodes.append(done)

    def sell_all(sym, d, price, reason):
        if sym in units:
            ep[sym]["reason"] = reason
            trade(sym, d, -units[sym], price)

    for i, d in enumerate(days):
        o = px_open.loc[d]
        on = bool(p.regime.loc[d])
        if not on:
            for s in list(units):
                sell_all(s, d, float(o[s]), "REGIME_OFF")
            stopped.clear()
        else:
            for s in list(units):                          # حد ضرر متحرک (با بسته شدن D−1)
                c_prev = prev_close.loc[d, s]
                if np.isfinite(atr.loc[d, s]) and c_prev < peak[s] - cfg.trail_atr * atr.loc[d, s]:
                    sell_all(s, d, float(o[s]), "TRAIL")
                    stopped.add(s)
            reb = (not prev_on) or last_reb is None or (d - last_reb).days >= cfg.rebalance
            if reb:
                last_reb = d
                stopped.clear()
                equity = cash + sum(u * float(o[s]) for s, u in units.items())
                w = combine_core(target_weights(score.loc[d], vol.loc[d], members_all.loc[d], cfg), cfg)
                if cfg.target_vol is not None and not w.empty:
                    pos = logret.index.get_loc(d)
                    k, sig = vol_scale(w, logret.iloc[max(0, pos - cfg.vol_window):pos], cfg)   # تا D−1
                    w = w * k
                    scales.append({"date": d, "scale": k, "ex_ante_vol": sig, "exposure": float(w.sum())})
                w = w[[s for s in w.index if np.isfinite(o.get(s, np.nan)) and not np.isnan(p.open.loc[d, s])]]
                cur = {s: u * float(o[s]) / equity for s, u in units.items()}
                for s in list(units):                      # اول فروش‌ها
                    tw = float(w.get(s, 0.0))
                    if tw == 0.0:
                        if s in ep:
                            ep[s]["reason"] = "ROTATE"
                        trade(s, d, -units[s], float(o[s]))
                    elif cur[s] - tw >= cfg.band:
                        trade(s, d, -(cur[s] - tw) * equity / float(o[s]), float(o[s]))
                for s, tw in w.items():                    # بعد خریدها (محدود به نقد موجود)
                    cw = units.get(s, 0.0) * float(o[s]) / equity
                    if tw - cw >= cfg.band:
                        spend = min((tw - cw) * equity, cash / (1 + cfg.cost))
                        if spend > 1.0:
                            trade(s, d, spend / float(o[s]), float(o[s]))
                            peak.setdefault(s, float(o[s]))
        prev_on = on
        c = px_close.loc[d]
        for s in units:
            peak[s] = max(peak.get(s, float(c[s])), float(c[s]))
        eq.append(cash + sum(u * float(c[s]) for s, u in units.items()))
    # پایان دوره: پوزیشن‌های باز با بسته شدن آخر روز بسته می‌شوند (برای معیار، بدون اثر روی منحنی جز هزینه)
    if len(days):
        last = days[-1]
        for s in list(units):
            sell_all(s, last, float(px_close.loc[last, s]), "PERIOD_END")
        eq[-1] = cash
    equity = pd.Series(eq, index=days, dtype=float)
    tr = pd.DataFrame(episodes)
    mt = metrics(equity, tr, cfg, fees_total, turnover)
    if len(equity):
        mt["turnover_x_avg_equity_per_year"] = round(turnover / float(equity.mean()) / max(len(equity) / 365, 1e-9), 2)
        mt["fees_pct_avg_equity_per_year"] = round(100 * fees_total / float(equity.mean()) / max(len(equity) / 365, 1e-9), 3)
    if scales:
        sc = pd.DataFrame(scales)
        mt["avg_exposure_at_rebalance"] = round(float(sc["exposure"].mean()), 3)
    return {"equity": equity, "trades": tr, "metrics": mt, "config": asdict(cfg), "period": [start, end],
            "scales": pd.DataFrame(scales)}


def metrics(eq: pd.Series, tr: pd.DataFrame, cfg: RotConfig, fees: float, turnover: float) -> dict:
    r = eq.pct_change().fillna(eq.iloc[0] / cfg.initial - 1 if len(eq) else 0.0) if len(eq) else pd.Series(dtype=float)
    years = max(len(eq) / 365.0, 1e-9)
    out = {"trades": int(len(tr)), "days": int(len(eq)),
           "net_pnl": round(float(eq.iloc[-1] - cfg.initial), 2) if len(eq) else 0.0,
           "max_dd_pct": round(100 * float((eq / eq.cummax().clip(lower=cfg.initial) - 1).min()), 2) if len(eq) else 0.0,
           "sharpe_daily_ann": round(float(r.mean() / r.std() * np.sqrt(365)), 3) if len(r) > 1 and r.std() > 0 else 0.0,
           "cagr_pct": round(100 * float((eq.iloc[-1] / cfg.initial) ** (1 / years) - 1), 2) if len(eq) else 0.0,
           "fees_paid": round(fees, 2), "turnover_x_per_year": round(turnover / cfg.initial / years, 2),
           "cost_per_side": cfg.cost, "daily_returns": r}
    if len(tr):
        wins, losses = tr.loc[tr.pnl > 0, "pnl"].sum(), -tr.loc[tr.pnl < 0, "pnl"].sum()
        out |= {"win_rate_pct": round(100 * float((tr.pnl > 0).mean()), 2),
                "profit_factor": round(float(wins / losses), 3) if losses > 0 else None,
                "gross_edge_pct": round(100 * float(tr.pnl_gross.sum() / tr.buy_notional.sum()), 3),
                "net_edge_pct": round(100 * float(tr.pnl.sum() / tr.buy_notional.sum()), 3),
                "median_hold_days": float((pd.to_datetime(tr.exit_time) - pd.to_datetime(tr.entry_time)).dt.days.median()),
                "exit_reasons": tr["reason"].value_counts().to_dict() if "reason" in tr else {}}
    return out


def yearly(res: dict) -> dict:
    eq = res["equity"]
    if not len(eq):
        return {}
    y = eq.groupby(eq.index.year).last()
    start = pd.concat([pd.Series([res["config"]["initial"]]), y.iloc[:-1]]).to_numpy()
    return {int(k): round(100 * float(v / s - 1), 2) for k, v, s in zip(y.index, y.to_numpy(), start)}


def btc_reference(p: Panel, start: str, end: str, cfg: RotConfig, use_regime: bool) -> dict:
    """مرجع (آزمایش نیست، قابل انتخاب نیست): BTC خرید و نگهداری، یا BTC فقط وقتی رژیم روشن است."""
    a, b = pd.Timestamp(start, tz="UTC"), pd.Timestamp(end, tz="UTC")
    days = p.close.index[(p.close.index >= a) & (p.close.index < b)]
    o, c = p.open["BTC"].ffill(), p.close["BTC"].ffill()
    cash, u, eq = cfg.initial, 0.0, []
    for d in days:
        want = bool(p.regime.loc[d]) if use_regime else True
        if want and u == 0:
            u = cash / (o.loc[d] * (1 + cfg.cost)); cash = 0.0
        elif not want and u > 0:
            cash = u * o.loc[d] * (1 - cfg.cost); u = 0.0
        eq.append(cash + u * c.loc[d])
    eq = pd.Series(eq, index=days)
    r = eq.pct_change().dropna()
    return {"net_pnl": round(float(eq.iloc[-1] - cfg.initial), 2),
            "max_dd_pct": round(100 * float((eq / eq.cummax() - 1).min()), 2),
            "sharpe_daily_ann": round(float(r.mean() / r.std() * np.sqrt(365)), 3) if r.std() > 0 else 0.0}
