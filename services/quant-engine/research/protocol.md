Frozen before replay. UTC 2022-01-01 through 2023-12-31. BTC, ETH, SOL spot USDT,
one third in independent sleeves, no leverage. Assume USDT at dollar parity.
Hourly spot features and perpetual basis. Use a pooled equal blend of shallow
LightGBM and CatBoost, logistic calibration on trailing 90 days. Refit each
six months expanding from 2020, using only matured targets strictly before
the next split. Separate 1/4/24h targets are future closes vs last closed
price. Report empirical calibration, direction and price vs persistence,
10/50/90% quantiles. Only 4h trades. Every fourth UTC hour, use candles
closed by that hour, execute one hour later at open. Hold spot when
P(up)>=0.52 and close>SMA200, cash otherwise, no repeated buys. Liquidate
at final December 2023 close. Cost 10 bp fees plus 5 bp slippage per side,
stress 30bp. Missing observations cannot trigger fresh orders. No tuning
on test. Report unfiltered buy and hold at identical first execution.
Retrospective selection of assets and prior project exposure to these years
mean this is historical replay, not an untouched prospective holdout.
Secondary data lacking reliable first-seen timestamps excluded from primary.
