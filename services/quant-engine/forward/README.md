# Quant Trade • Forward test

The candidate failed. It is not a recommendation. No private API keys, real
orders or external alerts are needed. The script starts in display-only mode.
The repository branch is forecast/tradingview-forward. See PLAN.md from
1cc5fbc for the criteria fixed before choosing the model.

From services/quant-engine with Python 3.12 and Node 24, assuming the
delivered results/ directory was extracted in the repository root:

```bash
python -m pip install -r research/requirements.txt pytest
export OMP_NUM_THREADS=2 OPENBLAS_NUM_THREADS=1
mkdir -p out
python -m forward.fetch data ../../results/manifest.json
python -m forward.lab data out
python -m forward.evaluate data out
python -m forward.risk data out
python -m pytest -q forward/test_lab.py
npm install --no-save --ignore-scripts pinets@0.13.1
for asset in BTC ETH SOL; do node forward/verify.cjs "$asset" out; done
python -m forward.check_pine out
```

Archive monthly Binance spot candles through Nov 2026 and daily files through
Dec 18. Timestamps change from ms to µs in 2025. Verify the 295 SHA-256
digests before training. Each bar is indexed by close time. Log returns at
six lags, realized volatility, volume and range, body, RSI, MACD, SMA200,
Bollinger and Ichimoku are available at that close. The five indicators
are included. External news and revised on-chain series lack verified
historical ingest timestamps and do not enter this price-only experiment.
This is a distinct model from the original watchlist and VT20.

The validation ranking uses exit-mark drawdown as a proxy, whereas evaluation
uses full hourly marked equity. The annual filters admitted 3 of 120 variants.
Some development MLPs hit the 45-epoch cap. No retuning on either test slice.
The winning 12-unit ReLU MLP uses a pooled calibration set of the preceding
180 days. Probability means net gain under the stated costs, conditional on
entry one hour later and a six-hour hold. The original filter at 50% is
retained to reproduce the experiment, not as a confidence guarantee.
No filling from future bars. Features and labels are purged at boundaries.
Scores near the end without a matured label are excluded. Fills in the
simulator occur at future opens, 0.15% all-in proxy per side. 1/3 per coin,
no leverage, no market impact or minimum size. Pre-2025 outages can remove
rows. Time intervals in summary.csv restart at 1000 USDT with no inventory.
Totals do not concatenate across resets. The whole row is the continuous
run. The baseline uses equal buy-and-hold from first eligible opening price
through last available open. Samples overlap and are not independent.
The later 192 risk variants use only 2022–24 annual validation. Require 100
trades, at least 15 each year, >=60% wins and every year positive. None
passed. They were never applied to the held-out period.

PineTS checks use a synthetic supported chart identity, standard 1h candles
and the experimental switch on. They verify the probability and marker times,
not TradingView server compilation, broker emulator fills or receipt of alerts.
The single-chart strategy uses 99.8% of its separate simulated balance and
cannot replicate three simultaneous sleeves. At an Ichimoku boundary in SOL
one probability differs by 0.177 percentage points without a signal change.
The last pending BTC exit had no subsequent open, so is not a completed trade.
No external alerts or deployments were activated.
