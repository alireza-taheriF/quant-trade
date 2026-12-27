"""All feature timestamps are bar END times, in UTC."""

import numpy as np
import pandas as pd
from . import indicators as I


def features(bars, perpetual):
    c = bars.close
    r = np.log(c).diff()
    x = pd.DataFrame(index=c.index)
    for h in (1, 4, 12, 24, 72, 168):
        x[f"mom{h}"] = np.log(c / c.shift(h))
    x["vol24"] = r.rolling(24).std()
    x["vol168"] = r.rolling(168).std()
    x["volume"] = bars.volume / bars.volume.rolling(24).mean()
    x["range"] = (bars.high - bars.low) / c
    x["body"] = c / bars.open - 1
    x["basis"] = perpetual.reindex(c.index) / c - 1
    x["basis24"] = x.basis.rolling(24).mean()
    x["rsi"] = I.rsi(c)
    x["macd"] = I.macd(c)["hist"] / c
    for n in (20, 50, 200):
        x[f"sma{n}"] = c / I.sma(c, n) - 1
    x[["band", "width"]] = I.bollinger(c)[["pct_b", "bandwidth"]]
    x[["cloud", "cross"]] = I.ichimoku(bars)[["cloud_pos", "tk_cross"]]
    x["atr"] = I.atr(bars) / c
    x["hour_sin"] = np.sin(c.index.hour * np.pi / 12)
    x["hour_cos"] = np.cos(c.index.hour * np.pi / 12)
    return x.replace([np.inf, -np.inf], np.nan)


def stratify(x):
    return np.select(
        [x.vol24 > 2 * x.vol168, x.sma200 > x.vol168 * 3, x.sma200 < -x.vol168 * 3],
        ["shock", "up", "down"],
        default="flat",
    )


def direction_models(X, y, calibration, actual):
    from catboost import CatBoostClassifier
    from lightgbm import LGBMClassifier
    from sklearn.linear_model import LogisticRegression

    l = LGBMClassifier(
        n_estimators=65,
        learning_rate=0.04,
        num_leaves=9,
        min_child_samples=250,
        random_state=17,
        n_jobs=2,
        verbosity=-1,
    )
    b = CatBoostClassifier(
        iterations=65,
        depth=4,
        learning_rate=0.05,
        random_seed=17,
        thread_count=2,
        verbose=False,
        allow_writing_files=False,
    )
    l.fit(X, y)
    b.fit(X, y)
    z = (
        l.predict_proba(calibration)[:, 1]
        + b.predict_proba(calibration, thread_count=2)[:, 1]
    ) / 2
    k = LogisticRegression(C=1).fit((z - 0.5).reshape(-1, 1) * 10, actual)
    return l.booster_, b, [float(k.intercept_[0]), float(k.coef_[0, 0])]


def quantiles(X, y):
    import lightgbm as gb

    return [
        gb.train(
            dict(
                objective="quantile",
                alpha=a,
                num_leaves=9,
                min_data_in_leaf=200,
                learning_rate=0.06,
                num_threads=2,
                verbosity=-1,
                seed=17,
            ),
            gb.Dataset(X, label=y),
            num_boost_round=65,
        )
        for a in (0.1, 0.5, 0.9)
    ]


def predict(models, X):
    l, b, k, q = models
    p1 = l.predict(X, num_threads=2)
    p2 = b.predict_proba(X, thread_count=2)[:, 1]
    p = 1 / (1 + np.exp(-k[0] - k[1] * 10 * ((p1 + p2) / 2 - 0.5)))
    out = pd.DataFrame(dict(p=p, lgb=p1, cat=p2), index=X.index)
    if q:
        out[["lo", "mid", "hi"]] = np.sort(
            np.stack([v.predict(X, num_threads=2) for v in q], axis=1), axis=1
        )
    return out
