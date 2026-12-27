from .data import SYMS, read, H
from .run import T
from engine.shadow import train, forecast, dataset
import pandas as pd
from pathlib import Path
import sys, json

root, out = map(Path, sys.argv[1:3])


def opening(s, folder):
    b = read(root / folder, s, {})
    b.index = b.index - H
    return b


frames = [dataset(opening(s, "bars"), opening(s, "fut")) for s in SYMS]
sample = T + pd.Timedelta(days=365)
b = train([x.loc[sample - 540 * 24 * H : sample] for x in frames], sample)
r = {s: forecast(x.loc[:sample], b, sample) for s, x in zip(SYMS, frames)}
assert all(r.values())
assert forecast(frames[0].loc[:sample], b, sample + H) is None
(out / "shadow_sample.json").write_text(json.dumps(r, indent=2))
