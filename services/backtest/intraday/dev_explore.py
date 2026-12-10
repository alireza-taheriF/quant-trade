import sys, itertools, pandas as pd, numpy as np, warnings
warnings.filterwarnings('ignore')
sys.path.insert(0, '/home/claude/alireza-taherif/quant-trade/services/backtest')
from intraday.sim import SimConfig, simulate, stats
from intraday.model import ModelConfig, stack, walk_forward, to_signals
DEV_END = pd.Timestamp('2025-12-09', tz='UTC')
BPY = {'15m': 35040, '30m': 17520, '1h': 8760}
DEV_START = {'15m': '2025-05-01', '30m': '2024-07-01', '1h': '2022-09-01'}
tf = sys.argv[1]
px, feats = pd.read_pickle(f'/home/claude/work/feat_{tf}.pkl')
syms = list(px)
dev = lambda d: d[(d.index >= DEV_START[tf]) & (d.index < DEV_END)]
panel = {s: dev(px[s].join(feats[s][['atr_pct']])) for s in syms}
res = []
def run(name, sig, strength, cfg):
    c, t = simulate(panel, {s: dev(sig[s]) for s in syms}, cfg, {s: dev(strength[s]) for s in syms} if strength else None)
    st = stats(c, t, BPY[tf]); st['name'] = name; res.append(st); print(st, flush=True)
# قواعد ساده
for H in (() if 'noroles' in sys.argv else (1, 2, 4, 8)):
    cfg = SimConfig(hold_bars=H)
    R = {}
    for s in syms:
        f = feats[s]
        ich = np.where((f.ichi_cloud_pos == 1) & (f.ichi_tk_cross == 1) & (f.ichi_chikou_signal == 1) & (f.htf_cloud == 1), 1,
              np.where((f.ichi_cloud_pos == -1) & (f.ichi_tk_cross == -1) & (f.ichi_chikou_signal == -1) & (f.htf_cloud == -1), -1, 0))
        bb = np.where((f.bb_pct_b < 0) & (f.rsi < .3) & (f.adx < .2), 1, np.where((f.bb_pct_b > 1) & (f.rsi > .7) & (f.adx < .2), -1, 0))
        asia = np.where((f.asia_range_pos > 1) & (f.london == 1), 1, np.where((f.asia_range_pos < 0) & (f.london == 1), -1, 0))
        mst = np.where((f.macd_hist > 0) & (f.macd_hist.shift(1) <= 0) & (f.st_dir == 1), 1,
              np.where((f.macd_hist < 0) & (f.macd_hist.shift(1) >= 0) & (f.st_dir == -1), -1, 0))
        for k, v in (('ichimoku', ich), ('bb_revert', bb), ('asia_break', asia), ('macd_st', mst)):
            R.setdefault(k, {})[s] = pd.Series(v, index=f.index)
    for k in R:
        run(f'{k} H={H}', R[k], None, cfg)
# مدل یادگیرنده
for H in (1, 2, 4, 8):
    data = stack(feats, px, H)
    mc0 = ModelConfig(hold_bars=H, train_months=12 if tf != '15m' else 0)
    pr0 = walk_forward(data[data.index < DEV_END], DEV_START[tf], str(DEV_END.date()), mc0, {'15m':'15min','30m':'30min','1h':'1h'}[tf], quantiles=(0.8, 0.9, 0.97))
    pr0.to_pickle(f'/home/claude/work/pred_{tf}_H{H}.pkl')
    for q in (0.8, 0.9, 0.97):
        mc = ModelConfig(hold_bars=H, entry_quantile=q, train_months=mc0.train_months)
        pr = pr0.assign(th=pr0[f'th_{q}'])
        sig, stg = to_signals(pr, mc, syms)
        run(f'ml H={H} q={q}', sig, stg, SimConfig(hold_bars=H))
        mc2 = ModelConfig(**{**mc.__dict__, 'long_only': True}); sig, stg = to_signals(pr, mc2, syms)
        run(f'ml-long H={H} q={q}', sig, stg, SimConfig(hold_bars=H))
pd.DataFrame(res).to_csv(f'/home/claude/work/dev_{tf}.csv', index=False)
