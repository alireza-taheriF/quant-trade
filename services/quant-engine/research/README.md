# Historical replay and shadow watchlist

Run from services/quant-engine, Python 3.12, separate virtualenv for research and
watch workers. This does not require any exchange keys or trading permissions.

```bash
python -m pip install -r research/requirements.txt
export OPENBLAS_NUM_THREADS=1 OMP_NUM_THREADS=2
python -c 'from pathlib import Path; from research.data import download,hn_download; download(Path("data"),2024); hn_download(Path("data"))'
python -m research.run data output
python -m research.check data output
python -m research.news_trial data output
python -m research.cost_trial data output
python -m research.cost_trial data output/2024 --2024
python -m research.smoke data output
```

The public archives can change. Compare checksums.json for hourly candles.
The Fed calendar is rolling. If a meeting disappears, use the statement filenames
in fed.csv under the Federal Reserve press release path in data.py. Only
2021–23 US policy announcements at 14:00 ET are tagged, from one hour after
release for 24 hours. Do not mix revised_context or news with the main result.
The HN archive uses 48 monthly queries, BTC keyword, submission +1h, not
publication or ingest time. Later edits/deletions cannot be excluded. These
are rule-based classifications, not verified market news. The context variant
uses Coin Metrics BTC observations delayed 72h from date start and Alternative.me
data delayed 48h. Vintage availability unknown. No hindsight feed is traded live.

The hourly index is close time in UTC. For bar t the forecast targets close t+h.
A decision at t can only enter at the open at t+1, represented in a candle
ending t+2. The main rule mismatches forecast and holding period by one hour.
Post hoc cost_trial instead predicts log(open t+5/open t+1) with past observations
clipped at ±10%, enters above the round-trip cost when above SMA200, exits
when the expectation falls to zero or below, or the SMA condition fails.
This separate regression does not use calibrated probabilities or news.
2024 starts with fresh cash. Liquidity, spread dynamics, taxes, minimum size,
intrabar drawdowns and order book fills are not modeled. No shorting, funding
or copy fees. Predictions overlap. A nominal 80% interval is not a guarantee.
2022–23 and 2024 are historical data, not a live trial.

Apply database/watchlist.sql after schema and auth. In separate processes with
DATABASE_URL configured, run python -m engine.shadow and WATCH_FORECAST=1
python -m engine.watch_worker. The former fetches 540 days of public spot
and perpetual bars at daily retraining and recomputes 1/4/24h forecasts hourly.
It uses a rolling training window, unlike the expanding historical replay.
Only the research 4h estimate appears in the web list. The SIGNAL alert follows
the 4h rule, sampled hourly. No orders. The worker stores hourly forecasts in
research_forecasts, never overwriting an earlier forecast. A Telegram token
and linked account are only needed for external alerts. Do not supply keys
in chat. No live service was deployed. The offline smoke example uses 2023
bars. Running PostgreSQL tests requires an isolated disposable database, as
the test fixtures truncate tables. Local tests used PostgreSQL 16 with a
uuid_generate_v4 wrapper around gen_random_uuid in place of uuid-ossp.
