Development only. Do not fetch 2025 or later. Fixed parameters before scoring.
BTC, ETH, SOL spot. Fit expanding 2020 onward, recalibrate over preceding 180
days, purge outcomes crossing boundaries. Score 2022, 2023, 2024 separately.
Use four paired variants (technical; +executed flow; +events; +both), same
hourly timestamps and LightGBM parameters. Seven-day paired block bootstrap
of Brier differences pooling all symbols by day. News is exploratory: HN
submission is not receipt, missing edits possible. Lag one hour, sensitivity
check at 24h. Include historical Fed statements with timestamp + one hour.
Primary probability target: profitable six-hour hold after 15bp per side.
Execute at next hour open after waiting one hour, no same-asset overlap.
Threshold 50% for comparison with previous experiment. Also predefine
a selective policy: calibrated probability >=55%, estimated net log return
> 0.003, above SMA200, volatility below prior training 90th percentile.
Include 24h as secondary horizon. Portfolio $1000 split equally, 30bp stress.
Require improved Brier, >=100 trades, >=60% wins, drawdown <=20%, positive
every year and under stress before further evaluation. No live promotion.
