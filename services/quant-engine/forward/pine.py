"""Portable Pine v6 inference for the selected dense model, no network requests."""

import numpy as np


def num(x):
    return "(" + format(float(x), ".15f") + ")"


def dense(weights, bias, letter):
    return num(bias) + "".join(
        " + " + num(w) + " * " + letter + str(i) for i, w in enumerate(weights)
    )


def export(cfg, params, out, cols):
    m, mu, sd, cal, base = params
    assert (
        cfg["kind"] == "neural"
        and cfg["h"] == 6
        and not cfg["trend"]
        and cfg["threshold"] == 0.5
    )
    lines = [
        """//@version=6
strategy("Quant Trade | 6h research • paper only", overlay=true, initial_capital=1000, default_qty_type=strategy.percent_of_equity, default_qty_value=99.8, pyramiding=0, commission_type=strategy.commission.percent, commission_value=0.15, calc_on_every_tick=false, process_orders_on_close=false, max_labels_count=300)
// One Binance spot pair per standard 60-minute chart. Not a portfolio.
// Experimental only. Probability is for a positive return net of both costs.
// Next hour open after a one-hour wait, six hours in position.
bool eligible = timeframe.period == "60" and (syminfo.tickerid == "BINANCE:BTCUSDT" or syminfo.tickerid == "BINANCE:ETHUSDT" or syminfo.tickerid == "BINANCE:SOLUSDT") and chart.is_standard
if not eligible
    runtime.error("Use standard BINANCE:BTCUSDT, ETHUSDT or SOLUSDT 60-minute spot candles.")
bool showResearch = input.bool(false, "Show experimental orders and enable paper alerts")
clip(float a) => math.min(5.0, math.max(-5.0, a))
sig(float a) => 1.0 / (1.0 + math.exp(-a))
float one = math.log(close / close[1])
float lineM = ta.ema(close, 12) - ta.ema(close, 26)
float histogram = lineM - ta.ema(lineM, 9)
float cloudA = ((ta.highest(high,9) + ta.lowest(low,9) + ta.highest(high,26) + ta.lowest(low,26)) / 4.0)[25]
float cloudB = ((ta.highest(high,52) + ta.lowest(low,52)) / 2.0)[25]
float positionCloud = close > math.max(cloudA,cloudB) ? 1.0 : close < math.min(cloudA,cloudB) ? -1.0 : 0.0
float band = 0.5 + (close - ta.sma(close,20)) / (4.0 * ta.stdev(close,20))"""
    ]
    expr = ["math.log(close / close[" + str(i) + "])" for i in [1, 4, 12, 24, 72, 168]]
    expr += [
        "ta.stdev(one,24)",
        "volume / ta.sma(volume,24)",
        "(high-low)/close",
        "close/open-1.0",
        "ta.rsi(close,14)",
        "histogram/close",
        "close/ta.sma(close,200)-1.0",
        "band",
        "positionCloud",
    ]
    assert len(expr) == len(cols)
    for i, e in enumerate(expr):
        lines.append(f"float x{i} = clip((({e}) - {num(mu[i])}) / {num(sd[i])})")
    for j, w in enumerate(m.coefs_[0].T):
        lines.append(
            f"float a{j} = math.max(0.0, " + dense(w, m.intercepts_[0][j], "x") + ")"
        )
    lines.append(
        "float raw = sig(" + dense(m.coefs_[1][:, 0], m.intercepts_[1][0], "a") + ")"
    )
    lines.append(
        "float prob = sig("
        + num(cal.intercept_[0])
        + " + "
        + num(cal.coef_[0, 0])
        + " * 10.0 * (raw - 0.5))"
    )
    lines.append("""bool ready = bar_index >= 500 and time + 3600000 >= 1735689600000 and time - time[199] == 716400000 and not na(prob)
var int orderBar = na
var float lockedP = na
bool setup = false
bool enterNow = false
bool exitNow = false
if barstate.isconfirmed and showResearch and eligible
    if not na(orderBar) and bar_index == orderBar + 7
        exitNow := true
        strategy.close("Paper", comment="SELL")
        alert("PAPER SELL " + syminfo.tickerid + " | 6h elapsed", alert.freq_once_per_bar_close)
        orderBar := na
    if not na(orderBar) and bar_index == orderBar + 1
        enterNow := true
        strategy.entry("Paper", strategy.long, comment="BUY")
        alert("PAPER BUY " + syminfo.tickerid + " | P(net gain) " + str.tostring(lockedP * 100, "#.0") + "% | exit after 6h", alert.freq_once_per_bar_close)
    if na(orderBar) and ready and prob >= 0.50
        setup := true
        orderBar := bar_index
        lockedP := prob
plot(ready ? prob * 100 : na, "Net probability", display=display.data_window)
plotshape(setup, title="Watch", style=shape.circle, location=location.belowbar, color=color.orange, size=size.tiny)
plotshape(enterNow, title="Buy", text="BUY", style=shape.labelup, location=location.belowbar, color=color.teal, textcolor=color.white)
plotshape(exitNow, title="Sell", text="SELL", style=shape.labeldown, location=location.abovebar, color=color.maroon, textcolor=color.white)
var table statusBox = table.new(position.top_right, 1, 2)
if barstate.islast
    table.cell(statusBox, 0, 0, "RESEARCH ONLY | NOT VALIDATED", bgcolor=color.maroon, text_color=color.white)
    table.cell(statusBox, 0, 1, ready ? "P(net gain, 6h) " + str.tostring(prob*100,"#.0") + "%" : "Warm up: 501 hourly bars", bgcolor=color.black, text_color=color.white)""")
    (out / "QuantTrade.pine").write_text("\n".join(lines) + "\n")
