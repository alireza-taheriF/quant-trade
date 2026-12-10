import sys, pandas as pd, numpy as np, warnings; warnings.filterwarnings('ignore')
sys.path.insert(0, '/home/claude/alireza-taherif/quant-trade/services/backtest')
from intraday.sim import SimConfig, simulate, stats
from intraday.model import ModelConfig, to_signals
tf = sys.argv[1]; DEV_END = pd.Timestamp('2025-12-09', tz='UTC')
DEV_START = {'15m': '2025-05-01', '30m': '2024-07-01', '1h': '2022-09-01'}; BPY = {'15m': 35040, '30m': 17520, '1h': 8760}
px, feats = pd.read_pickle(f'/home/claude/work/feat_{tf}.pkl'); syms = list(px)
dev = lambda d: d[(d.index >= DEV_START[tf]) & (d.index < DEV_END)]
panel = {s: dev(px[s].join(feats[s][['atr_pct']])) for s in syms}
for H in map(int, sys.argv[2].split(',')):
    pr0 = pd.read_pickle(f'/home/claude/work/pred_{tf}_H{H}.pkl')
    for q in (0.9, 0.97):
        for lo in (False, True):
            mc = ModelConfig(hold_bars=H, long_only=lo); sig, stg = to_signals(pr0.assign(th=pr0[f'th_{q}']), mc, syms)
            for entry in ('taker', 'maker'):
                for sq in (False, True):
                    cfg = SimConfig(hold_bars=H, entry=entry, stop_sqrt_h=sq)
                    c, t = simulate(panel, {s: dev(sig[s]) for s in syms}, cfg, {s: dev(stg[s]) for s in syms})
                    st = stats(c, t, BPY[tf])
                    print(f"H={H} q={q} long={lo:d} {entry:5s} sqrtStop={sq:d}  final={st['final']:8.0f} dd={st['max_dd_pct']:6.1f} sh={st['sharpe']:5.2f} n={st['trades']:5d} win={st.get('win_rate_pct')} avg={st.get('avg_trade_bp')}", flush=True)
