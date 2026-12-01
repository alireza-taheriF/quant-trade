"""انتخاب Walk-Forward: برای هر سال Y، استراتژی (یا سبدی از استراتژی‌ها) فقط با بازده سال‌های
قبل از Y انتخاب می‌شود و بعد سال Y از ۱۰٬۰۰۰ دلار اجرا می‌شود. سه قاعده انتخاب از قبل تعریف شده‌اند."""
import numpy as np, pandas as pd

m = pd.read_pickle("reports/menu_returns.pkl")
LEVS = (0.5, 1.0, 1.5, 2.0)
TEST = list(range(2021, 2027))


def lev_series(r: pd.Series, lev: float) -> pd.Series:
    return (lev * r).clip(lower=-0.99)


def year_final(r: pd.Series) -> float:
    return 10_000 * float(np.prod(1 + r.to_numpy()))


def stats_prior(r: pd.Series, Y: int):
    prior = r[r.index.year < Y]
    prior = prior[prior.index >= "2020-05-01"]  # جهان ۴۰تایی از حدود آوریل ۲۰۲۰ کامل می‌شود
    ys = sorted(set(prior.index.year))
    finals = [year_final(prior[prior.index.year == y]) for y in ys]
    sh = prior.mean() / prior.std() * np.sqrt(365) if prior.std() > 0 else 0
    return min(finals), sh, finals


def run(rule: str):
    out = {}
    picks = {}
    for Y in TEST:
        scored = []
        for c in m.columns:
            for lev in LEVS:
                r = lev_series(m[c], lev)
                worst, sh, _ = stats_prior(r, Y)
                scored.append((c, lev, worst, sh))
        df = pd.DataFrame(scored, columns=["cfg", "lev", "worst", "sharpe"])
        if rule == "max_worst_prior_year":
            top = df.sort_values(["worst", "sharpe"], ascending=False).head(1)
        elif rule == "max_sharpe_prior":
            top = df[df.lev == 1.0].sort_values("sharpe", ascending=False).head(1)
        else:  # ensemble: ۵ استراتژی برتر بر اساس شارپ گذشته، وزن برابر، اهرم ۱
            top = df[df.lev == 1.0].sort_values("sharpe", ascending=False).head(5)
        ry = sum(lev_series(m[c], lev) for c, lev in zip(top.cfg, top.lev)) / len(top)
        ry = ry[ry.index.year == Y]
        out[Y] = round(year_final(ry))
        picks[Y] = list(zip(top.cfg, top.lev))
    return out, picks


for rule in ("max_worst_prior_year", "max_sharpe_prior", "ensemble_top5_sharpe"):
    res, picks = run(rule)
    print(f"{rule:22s}", res, " worst:", min(res.values()))
    for Y in TEST:
        print("     ", Y, picks[Y][:5])
btc = {Y: round(year_final(m["btc_hold"][m.index.year == Y])) for Y in TEST}
print("btc_hold              ", btc)
