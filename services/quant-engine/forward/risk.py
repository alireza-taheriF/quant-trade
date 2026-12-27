"""Follow-up research. Never opens forward files. Spot, fixed time exit,
no leverage, explicit fees, one open position per currency."""

from .lab import *
from lightgbm import LGBMRegressor, LGBMClassifier
from .evaluate import ledger


def run(root, out):
    book = load(root, out)
    records = []
    for h in (12, 24, 72, 168):
        d, cols = panel(book, h)
        d = d.dropna().copy()
        d = d[d.index.hour % 4 == 0]
        d["risk"] = d.vol.clip(0.002, 0.04) * np.sqrt(h)
        d["net"] = np.log(d.exit * (1 - C) / (d.entry * (1 + C)))
        d["target"] = (d.net / d.risk).clip(-4, 4)
        splits = []
        for y in (2022, 2023, 2024):
            t = ts(y)
            u = ts(y + 1)
            cut = t - 180 * 24 * H
            a = d[d.index + (h + 1) * H < cut]
            b = d[(d.index >= cut) & (d.index + (h + 1) * H < t)]
            z = d[(d.index >= t) & (d.index + (h + 1) * H < u)].copy()
            opts = dict(
                n_estimators=50,
                num_leaves=7,
                min_child_samples=120,
                learning_rate=0.05,
                random_state=17,
                verbosity=-1,
                n_jobs=2,
            )
            m = LGBMRegressor(**opts).fit(a[cols], a.target)
            k = LGBMClassifier(**opts).fit(a[cols], a.y)

            def raw(f):
                return (
                    np.stack(
                        (m.predict(f[cols]), k.predict_proba(f[cols])[:, 1] - 0.5),
                        axis=1,
                    )
                    * 10
                )

            c = LogisticRegression().fit(raw(b), b.y)
            z["prob"] = c.predict_proba(raw(z))[:, 1]
            z["base"] = b.y.mean()
            z["edge"] = m.predict(z[cols]) * z.risk
            splits.append(z)
        for rule in ["all", "up", "pullback", "breakout", "calm", "oversold"]:
            for p in [0.50, 0.55, 0.60, 0.65]:
                for edge in [0, 0.003]:
                    metrics = []
                    for y, z in zip((2022, 2023, 2024), splits):
                        mask = {
                            "all": True,
                            "up": z.trend > 0,
                            "pullback": (z.trend > 0) & (z.rsi < 50),
                            "breakout": (z.trend > 0) & (z.bb > 1),
                            "calm": (z.vol < 0.01) & (z.trend > 0),
                            "oversold": z.rsi < 30,
                        }[rule]
                        tr = deals(z[mask & (z.edge > edge)], h, p, False, ts(y + 1))
                        metrics.append((len(tr), tr.win.sum(), quick(tr)[0], tr))
                    total = sum(v[0] for v in metrics)
                    win = sum(v[1] for v in metrics) / max(total, 1)
                    result = dict(
                        h=h,
                        rule=rule,
                        threshold=p,
                        min_edge=edge,
                        n=total,
                        win=win,
                        min_n=min(v[0] for v in metrics),
                        **{
                            "return_" + str(y): v[2]
                            for y, v in zip((2022, 2023, 2024), metrics)
                        },
                    )
                    result["screen"] = bool(
                        total >= 100
                        and win >= 0.60
                        and result["min_n"] >= 15
                        and min(v[2] for v in metrics) > 0
                    )
                    records.append(result)
        print(h, flush=True)
    results = pd.DataFrame(records)
    results.to_csv(out / "risk_dev.csv", index=False)
    print(
        results.screen.sum(),
        results[results.n >= 100].sort_values("win").tail(4).to_string(index=False),
    )


if __name__ == "__main__":
    run(*map(Path, sys.argv[1:3]))
