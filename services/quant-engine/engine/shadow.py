"""Research forecasts only. No account or order access."""

from functools import lru_cache
import pandas as pd
import numpy as np
from .probability import features, direction_models, quantiles, predict, stratify

H = pd.Timedelta(hours=1)
COINS = ("BTC", "ETH", "SOL")


def dataset(spot, perp):
    bars = spot.copy()
    bars.index = bars.index + H
    bars = bars.sort_index().asfreq("h")
    prices = perp.close.copy()
    prices.index = prices.index + H
    x = features(bars, prices)
    x["price"] = bars.close
    for h in (1, 4, 24):
        x[str(h)] = np.log(bars.close.shift(-h) / bars.close)
    return x


def train(frames, at):
    d = pd.concat(frames).sort_index()
    cols = [c for c in d if c not in ("1", "4", "24", "price")]
    d = d.dropna(subset=cols)
    models = {}
    cut = at - 90 * 24 * H
    for h in (1, 4, 24):
        a = d[(d.index + h * H < cut)].dropna(subset=[str(h)])
        b = d[(d.index >= cut) & (d.index + h * H < at)].dropna(subset=[str(h)])
        if len(a) < 5000 or len(b) < 1000:
            raise ValueError("insufficient history")
        models[h] = (
            *direction_models(a[cols], a[str(h)] > 0, b[cols], b[str(h)] > 0),
            quantiles(a[cols], a[str(h)]),
        )
    return cols, models


def forecast(frame, bundle, now):
    cols, models = bundle
    if frame.empty or frame.index[-1] != now.floor("h"):
        return None
    x = frame[cols].iloc[-1:]
    if not np.isfinite(x.values).all():
        return None
    c = float(frame.price.iloc[-1])
    out = {
        "asof": x.index[0].isoformat(),
        "price": c,
        "regime": str(stratify(x)[0]),
        "research_only": True,
        "above200": bool(x.sma200.iloc[0] > 0),
    }
    for h, model in models.items():
        r = predict(model, x).iloc[0]
        out[str(h)] = dict(
            up=float(r.p),
            low=c * np.exp(r.lo),
            median=c * np.exp(r.mid),
            high=c * np.exp(r.hi),
        )
    return out


@lru_cache(maxsize=1)
def venues():
    from pipeline.market_data import MarketData

    return MarketData(["binance"]), MarketData(["binanceusdm"], "swap")


def fetch(s, **kwargs):
    a, b = venues()
    return dataset(a.ohlcv(s, "1h", **kwargs), b.ohlcv(s, "1h", **kwargs))


@lru_cache(maxsize=1)
def bundle(day):
    start = day - 540 * 24 * H
    frames = [
        fetch(
            s,
            limit=900,
            since_ms=int(start.timestamp() * 1000),
            until_ms=int(day.timestamp() * 1000),
        )
        for s in COINS
    ]
    return train(frames, day)


@lru_cache(maxsize=6)
def current(symbol, hour):
    if symbol not in COINS:
        return None
    models = bundle(hour.normalize())
    return forecast(fetch(symbol, limit=800), models, hour)


def main():
    import sys, os, time, logging, psycopg
    from psycopg.types.json import Jsonb
    from pathlib import Path

    sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "data-pipeline"))
    while True:
        hour = pd.Timestamp.now(tz="UTC").floor("h")
        for s in COINS:
            try:
                payload = current(s, hour)
                if payload is None:
                    current.cache_clear()
                    continue
                with psycopg.connect(os.environ["DATABASE_URL"]) as conn:
                    conn.execute(
                        """INSERT INTO research_forecasts(symbol,asof,model,payload)
                        VALUES (%s,%s,'rolling-v1',%s) ON CONFLICT DO NOTHING""",
                        (s, hour, Jsonb(payload)),
                    )
            except Exception:
                logging.exception("shadow forecast unavailable %s", s)
        time.sleep(60)


if __name__ == "__main__":
    main()
