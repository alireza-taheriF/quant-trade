"""فاز ۳: Meta-Labeling + Triple-Barrier + Purged Walk-Forward، فقط لانگ اسپات با فیلتر رژیم.

جریان:
  ۱. کاندیدها: قاعده اولیه روی هر نماد عضو یونیورس همان روز.
  ۲. برچسب Triple-Barrier (labels.py) برای هر کاندید.
  ۳. Walk-forward فصلی با پاکسازی: مدل هر فصل فقط روی کاندیدهایی آموزش می‌بیند که برچسبشان
     (exit_time) دست‌کم embargo قبل از شروع فصل بسته شده. ۸۰٪ اول (زمانی) برای آموزش طبقه‌بند،
     ۲۰٪ آخر برای کالیبراسیون Isotonic، با فاصله پاکسازی بینشان.
  ۴. تصمیم: رژیم روشن و p_calibrated ≥ p_required(TP, SL) + margin، که p_required از اقتصاد
     معامله می‌آید (لبه ناخالص ≥ ۰٫۹٪)، نه از بهینه‌سازی.
  ۵. شبیه‌سازی پرتفوی با هزینه ۰٫۱۵٪ هر طرف (۰٫۳٪ رفت‌وبرگشت).
"""
from __future__ import annotations

from dataclasses import asdict, dataclass, field

import numpy as np
import pandas as pd
from sklearn.ensemble import HistGradientBoostingClassifier
from sklearn.isotonic import IsotonicRegression

from engine import indicators as I

from .data import Market
from .features import add_btc_context, bar_features, primary_signal
from .labels import BarrierSpec, required_win_prob, triple_barrier, uniqueness_weights
from .regime import regime_daily, regime_on_bars


@dataclass(frozen=True)
class Config:
    primary: str = "breakout20"
    horizon_bars: int = 12
    margin: float = 0.0              # حاشیه اضافه روی p_required
    tp_atr: float = 3.0
    tp_floor: float = 0.03
    rr: float = 2.0
    target_gross_edge: float = 0.009
    wf_start: str = "2021-01-01"     # اولین فصل آزمون (۲۰۲۰ فقط آموزش)
    min_train: int = 300
    embargo_days: int = 2
    use_regime: bool = True
    max_positions: int = 5
    alloc: float = 0.2
    fee: float = 0.001
    slippage: float = 0.0005
    initial: float = 10_000.0
    seed: int = 7

    @property
    def spec(self) -> BarrierSpec:
        return BarrierSpec(self.tp_atr, self.tp_floor, self.rr, self.horizon_bars)


def build_candidates(m: Market, cfg: Config) -> pd.DataFrame:
    regime = regime_daily(m.d1, m.universe, m.btc)
    feats_cache = {}
    for s, df in m.h4.items():
        ind = I.compute_all(df)
        feats_cache[s] = (ind, bar_features(df, m.d1[s], ind))
    btc_f = feats_cache[m.btc][1]
    rows = []
    for s, df in m.h4.items():
        ind, f = feats_cache[s]
        f = add_btc_context(f, btc_f)
        sig = primary_signal(df, cfg.primary, ind).fillna(False)
        member = m.universe[s].reindex(df.index.floor("1D")).fillna(False).to_numpy() if s in m.universe else np.zeros(len(df), bool)
        cand = np.flatnonzero(sig.to_numpy() & member)
        if not len(cand):
            continue
        lab = triple_barrier(df, f["atr_pct"], cand, cfg.spec)
        if lab.empty:
            continue
        lab["sym"] = s
        lab["regime_on"] = regime_on_bars(regime, pd.DatetimeIndex(lab["t"])).to_numpy()
        X = f.loc[lab["t"]].reset_index(drop=True)
        reg = regime.reindex(pd.DatetimeIndex(lab["t"]).floor("1D"))[["btc_above_200", "btc_sma50_up", "breadth"]].astype(float).reset_index(drop=True)
        lab = pd.concat([lab.reset_index(drop=True), X, reg.add_prefix("reg_")], axis=1)
        lab["w"] = uniqueness_weights(lab["entry_time"], lab["exit_time"], df.index)
        rows.append(lab)
    out = pd.concat(rows, ignore_index=True).sort_values("t").reset_index(drop=True)
    return out


FEATURES_EXCLUDE = {"t", "entry_time", "exit_time", "entry", "exit", "label", "reason", "ret_gross", "sym", "w", "regime_on"}


def feature_cols(c: pd.DataFrame) -> list[str]:
    return [k for k in c.columns if k not in FEATURES_EXCLUDE]


def fold_sets(c: pd.DataFrame, fold_start: pd.Timestamp, cfg: Config):
    """مجموعه آموزش و کالیبراسیون فصلی که از fold_start شروع می‌شود، با پاکسازی و embargo.
    - آموزش + کالیبراسیون: فقط برچسب‌هایی که exit_time < fold_start − embargo
    - ۸۰٪ اول زمانی برای fit (با پاکسازی دوباره قبل از شروع بخش کالیبراسیون)، ۲۰٪ آخر برای cal"""
    emb = pd.Timedelta(days=cfg.embargo_days)
    train = c[c["exit_time"] < fold_start - emb]
    if len(train) < cfg.min_train:
        return None
    split_t = train["t"].iloc[int(len(train) * 0.8)]
    fit = train[train["exit_time"] < split_t - emb]
    cal = train[train["t"] >= split_t]
    if len(fit) < cfg.min_train // 2 or len(cal) < 30 or fit["label"].nunique() < 2:
        return None
    return fit, cal


def walk_forward(c: pd.DataFrame, cfg: Config, end: pd.Timestamp | None = None) -> pd.DataFrame:
    """احتمال کالیبره‌شده برای هر کاندید در فصل‌های آزمون. فقط از برچسب‌های بسته‌شده قبل از فصل."""
    cols = feature_cols(c)
    start = pd.Timestamp(cfg.wf_start, tz="UTC")
    end = end or (c["t"].max() + pd.Timedelta(days=1))
    bounds = list(pd.date_range(start, end, freq="QS")) + [end]
    preds = []
    for a, b in zip(bounds[:-1], bounds[1:]):
        test = c[(c["t"] >= a) & (c["t"] < b)]
        if test.empty:
            continue
        sets = fold_sets(c, a, cfg)
        if sets is None:
            continue
        fit, cal = sets
        # ویژگی کاملاً خالی در داده آموزش این فصل (مثلاً SMA200 روزانه در ماه‌های اول) کنار می‌رود؛
        # همان فهرست برای fit، کالیبراسیون و آزمون (binning وزن‌دار sklearn ۱٫۹ با ستون تماماً NaN خطا می‌دهد)
        use = [k for k in cols if fit[k].notna().any()]
        clf = HistGradientBoostingClassifier(max_iter=200, learning_rate=0.05, max_leaf_nodes=15,
                                             min_samples_leaf=max(20, len(fit) // 50), l2_regularization=1.0, random_state=cfg.seed)
        clf.fit(fit[use], fit["label"], sample_weight=fit["w"])
        iso = IsotonicRegression(out_of_bounds="clip", y_min=0, y_max=1)
        iso.fit(clf.predict_proba(cal[use])[:, 1], cal["label"], sample_weight=cal["w"])
        p = iso.predict(clf.predict_proba(test[use])[:, 1])
        preds.append(test.assign(p=p, fold=str(a.date()), n_train=len(fit)))
    return pd.concat(preds, ignore_index=True) if preds else pd.DataFrame()


def baseline_decisions(c: pd.DataFrame, cfg: Config) -> pd.DataFrame:
    """بنچمارک بدون مدل (فاز ۳B): هر کاندید قاعده اولیه در دوره آزمون، فقط با فیلتر رژیم.
    همان سدها، همان شبیه‌ساز و هزینه؛ تنها تفاوت با Meta-Labeling نبودن مدل است.
    اولویت ورودهای هم‌زمان (چون p ندارد): بیشترین مومنتوم ۶ کندلی (ret_6)."""
    d = c[c["t"] >= pd.Timestamp(cfg.wf_start, tz="UTC")].copy()
    d["p"] = np.nan
    d["p_req"] = required_win_prob(d["tp_pct"].to_numpy(), d["sl_pct"].to_numpy(), cfg.target_gross_edge)
    d["take"] = d["regime_on"].to_numpy(bool) if cfg.use_regime else True
    d["priority"] = d["ret_6"].fillna(-np.inf)
    return d.reset_index(drop=True)


def decide(pred: pd.DataFrame, cfg: Config) -> pd.DataFrame:
    p_req = required_win_prob(pred["tp_pct"].to_numpy(), pred["sl_pct"].to_numpy(), cfg.target_gross_edge)
    take = pred["p"].to_numpy() >= p_req + cfg.margin
    if cfg.use_regime:
        take &= pred["regime_on"].to_numpy(bool)
    return pred.assign(p_req=p_req, take=take, priority=pred["p"].to_numpy() - p_req)


def simulate(dec: pd.DataFrame, cfg: Config, closes: dict[str, pd.Series]) -> tuple[pd.Series, pd.DataFrame]:
    """پرتفوی اسپات فقط لانگ، ارزش‌گذاری روی بسته شدن هر کندل ۴ ساعته (mark-to-market).

    ورود در باز شدن کندل بعد از سیگنال (entry_time)، خروج در سد برچسب (exit_time، قیمت exit)،
    هزینه هر طرف fee + slippage. حداکثر max_positions هم‌زمان، یک پوزیشن در هر نماد، هر ورود
    alloc × ارزش لحظه‌ای (حداکثر نقد موجود). اولویت ورودهای هم‌زمان: بیشترین p − p_req."""
    side_cost = cfg.fee + cfg.slippage
    cands = dec[dec["take"]].sort_values(["entry_time", "priority", "sym"], ascending=[True, False, True])
    if cands.empty:
        return pd.Series(dtype=float), pd.DataFrame()
    t0, t1 = cands["entry_time"].min(), cands["exit_time"].max()
    grid = sorted({t for s in closes.values() for t in s.index if t0 <= t <= t1})
    px = {s: c.reindex(grid).ffill() for s, c in closes.items()}
    by_entry = {k: g for k, g in cands.groupby("entry_time")}
    cash, open_pos, trades, curve = cfg.initial, [], [], {}

    def close_pos(p):
        nonlocal cash
        proceeds = p["qty"] * p["exit"] * (1 - side_cost)
        cash += proceeds
        trades.append({**p["row"], "notional": p["cost"], "pnl": proceeds - p["cost"], "net_ret": proceeds / p["cost"] - 1})

    for i, ts in enumerate(grid):
        # ورودها در باز شدن کندل ts، قبل از خروج‌هایی که داخل همین کندل رخ می‌دهند
        mtm = cash + sum(p["qty"] * px[p["sym"]].iloc[i - 1] for p in open_pos) if i else cash
        for _, r in by_entry.get(ts, pd.DataFrame()).iterrows():
            if len(open_pos) >= cfg.max_positions or any(p["sym"] == r["sym"] for p in open_pos):
                continue
            notional = min(mtm * cfg.alloc, cash)
            if notional < 10:
                continue
            cash -= notional
            open_pos.append({"sym": r["sym"], "qty": notional * (1 - side_cost) / r["entry"], "entry": r["entry"],
                             "exit": r["exit"], "exit_time": r["exit_time"], "cost": notional, "row": r.to_dict()})
        for p in [p for p in open_pos if p["exit_time"] <= ts]:
            close_pos(p)
            open_pos.remove(p)
        curve[ts] = cash + sum(p["qty"] * px[p["sym"]].iloc[i] for p in open_pos)
    for p in open_pos:
        close_pos(p)
    return pd.Series(curve).sort_index(), pd.DataFrame(trades)


def metrics(eq: pd.Series, tr: pd.DataFrame, cfg: Config) -> dict:
    out = {"trades": int(len(tr))}
    if not len(tr):
        return out | {"net_pnl": 0.0}
    wins, losses = tr.loc[tr.pnl > 0, "pnl"].sum(), -tr.loc[tr.pnl < 0, "pnl"].sum()
    daily = eq.resample("1D").last().ffill()
    r = daily.pct_change().dropna()
    dd = float((daily / daily.cummax() - 1).min()) if len(daily) else 0.0
    out |= {
        "win_rate_pct": round(100 * float((tr["net_ret"] > 0).mean()), 2),
        "tp_hit_pct": round(100 * float((tr["reason"] == "TP").mean()), 2),
        "profit_factor": round(float(wins / losses), 3) if losses > 0 else None,
        "gross_edge_pct": round(100 * float(tr["ret_gross"].mean()), 3),
        "net_edge_pct": round(100 * float(tr["net_ret"].mean()), 3),
        "net_pnl": round(float(tr["pnl"].sum()), 2),
        "final_equity": round(float(cfg.initial + tr["pnl"].sum()), 2),
        "max_dd_pct": round(100 * dd, 2),
        "sharpe_daily_ann": round(float(r.mean() / r.std() * np.sqrt(365)), 3) if r.std() > 0 else 0.0,
        "daily_returns": r,
    }
    return out


def run(m: Market, cfg: Config, candidates: pd.DataFrame | None = None) -> dict:
    c = candidates if candidates is not None else build_candidates(m, cfg)
    pred = walk_forward(c, cfg)
    if pred.empty:
        return {"config": asdict(cfg), "candidates": len(c), "pred": pred, "trades": pd.DataFrame(), "equity": pd.Series(dtype=float)}
    dec = decide(pred, cfg)
    return {"config": asdict(cfg), "candidates": len(c), "pred": dec}


def evaluate(m: Market, dec: pd.DataFrame, cfg: Config, start: str, end: str, *, exclude_symbols: set[str] | None = None,
             only_symbols: set[str] | None = None) -> dict:
    """شبیه‌سازی جدا روی یک دوره (ورودهای همان دوره، شروع با سرمایه اولیه).

    منحنی سرمایه روزانه روی **کل تقویم دوره** ساخته می‌شود (روزهای بی‌معامله با ارزش ثابت)، پس Sharpe و
    افت حداکثر روزهای بیکار را هم می‌بینند (اصلاح فاز ۳B: در فاز ۳ فقط روزهای فعال حساب می‌شد).
    exclude_symbols / only_symbols برای آزمون‌های حساسیت سوگیری بقا."""
    a, b = pd.Timestamp(start, tz="UTC"), pd.Timestamp(end, tz="UTC")
    part = dec[(dec["entry_time"] >= a) & (dec["entry_time"] < b)]
    if exclude_symbols:
        part = part[~part["sym"].isin(exclude_symbols)]
    if only_symbols is not None:
        part = part[part["sym"].isin(only_symbols)]
    eq, tr = simulate(part, cfg, {s: d["close"] for s, d in m.h4.items()})
    days = pd.date_range(a, b - pd.Timedelta(days=1), freq="1D")
    daily = eq.resample("1D").last().reindex(days).ffill().fillna(cfg.initial) if len(eq) else pd.Series(cfg.initial, index=days)
    out = metrics(daily, tr, cfg) if len(tr) else {"trades": 0, "net_pnl": 0.0, "sharpe_daily_ann": 0.0, "max_dd_pct": 0.0}
    out |= {"period": [start, end], "candidates": int(len(part)), "taken_signals": int(part["take"].sum()) if len(part) else 0,
            "days": len(days), "cost_per_side": cfg.fee + cfg.slippage}
    return {"metrics": out, "equity": daily, "trades": tr}
