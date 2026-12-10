"use client";

/**
 * نمودار کندل با اندیکاتورهای قابل‌انتخاب، با lightweight-charts (کتابخانه متن‌باز TradingView).
 * روی نمودار: SMA ۲۰/۵۰/۲۰۰، EMA ۹/۲۱، باندهای بولینگر، ابر ایچیموکو (تنکان، کیجون، اسپن A/B).
 * پنل‌های زیر: RSI ۱۴ (خطوط ۳۰/۷۰) و MACD (۱۲، ۲۶، ۹).
 */
import { useEffect, useMemo, useRef, useState } from "react";
import {
  CandlestickSeries,
  ColorType,
  createChart,
  HistogramSeries,
  LineSeries,
  LineStyle,
  type IChartApi,
  type Time,
} from "lightweight-charts";
import type { Candle } from "../../lib/market";
import * as I from "../../lib/indicators";
import { cx } from "../../lib/format";

export type IndicatorKey = "sma" | "ema" | "bb" | "ichimoku" | "rsi" | "macd";
export const INDICATOR_FA: Record<IndicatorKey, string> = {
  sma: "SMA ۲۰/۵۰/۲۰۰",
  ema: "EMA ۹/۲۱",
  bb: "بولینگر",
  ichimoku: "ایچیموکو",
  rsi: "RSI",
  macd: "MACD",
};

const css = (name: string, a = 1) => {
  if (typeof window === "undefined") return "#888";
  const v = getComputedStyle(document.documentElement).getPropertyValue(`--${name}`).trim().split(/\s+/).join(",");
  return a === 1 ? `rgb(${v})` : `rgba(${v},${a})`;
};

const toLine = (candles: Candle[], s: (number | null)[], shift = 0, barMs = 0) => {
  const out: { time: Time; value: number }[] = [];
  for (let i = 0; i < s.length; i++) {
    const v = s[i];
    if (v === null || !Number.isFinite(v)) continue;
    const t = i + shift < candles.length ? candles[i + shift].t : candles[candles.length - 1].t + (i + shift - candles.length + 1) * barMs;
    out.push({ time: Math.floor(t / 1000) as Time, value: v });
  }
  return out;
};

export function IndicatorChart({
  candles,
  height = 420,
  initial = ["sma", "bb", "ichimoku", "rsi", "macd"],
}: {
  candles: Candle[];
  height?: number;
  initial?: IndicatorKey[];
}) {
  const box = useRef<HTMLDivElement>(null);
  const chartRef = useRef<IChartApi | null>(null);
  const [on, setOn] = useState<Set<IndicatorKey>>(new Set(initial));
  const closes = useMemo(() => candles.map((c) => c.c), [candles]);

  useEffect(() => {
    if (!box.current || candles.length < 30) return;
    const barMs = candles.length > 1 ? candles[1].t - candles[0].t : 3600_000;
    const total = height + (on.has("rsi") ? 130 : 0) + (on.has("macd") ? 130 : 0);
    box.current.style.height = `${total}px`;
    const chart = createChart(box.current, {
      height: total,
      layout: { background: { type: ColorType.Solid, color: "transparent" }, textColor: css("muted"), fontFamily: "Vazirmatn, sans-serif", panes: { separatorColor: css("line") } },
      grid: { vertLines: { color: css("line", 0.4) }, horzLines: { color: css("line", 0.4) } },
      rightPriceScale: { borderColor: css("line") },
      timeScale: { borderColor: css("line"), timeVisible: true, rightOffset: 30 },
      crosshair: { mode: 0 },
      autoSize: true,
    });
    chartRef.current = chart;
    const main = chart.addSeries(CandlestickSeries, {
      upColor: css("long"), downColor: css("short"), borderVisible: false, wickUpColor: css("long"), wickDownColor: css("short"),
    });
    main.setData(candles.map((c) => ({ time: Math.floor(c.t / 1000) as Time, open: c.o, high: c.h, low: c.l, close: c.c })));
    const line = (data: { time: Time; value: number }[], color: string, width: 1 | 2 = 1, pane = 0, style = LineStyle.Solid) => {
      const s = chart.addSeries(LineSeries, { color, lineWidth: width, lineStyle: style, priceLineVisible: false, lastValueVisible: false, crosshairMarkerVisible: false }, pane);
      s.setData(data);
      return s;
    };
    if (on.has("sma")) {
      line(toLine(candles, I.sma(closes, 20)), "#f59e0b");
      line(toLine(candles, I.sma(closes, 50)), "#60a5fa", 2);
      line(toLine(candles, I.sma(closes, 200)), "#c084fc", 2);
    }
    if (on.has("ema")) {
      line(toLine(candles, I.ema(closes, 9)), "#facc15");
      line(toLine(candles, I.ema(closes, 21)), "#fb923c");
    }
    if (on.has("bb")) {
      const bb = I.bollinger(closes);
      line(toLine(candles, bb.upper), css("info", 0.8), 1, 0, LineStyle.Dashed);
      line(toLine(candles, bb.basis), css("info", 0.5));
      line(toLine(candles, bb.lower), css("info", 0.8), 1, 0, LineStyle.Dashed);
    }
    if (on.has("ichimoku")) {
      const ic = I.ichimoku(candles);
      line(toLine(candles, ic.tenkan), "#ef4444");
      line(toLine(candles, ic.kijun), "#3b82f6");
      // ابر: اسپن A و B با جابه‌جایی ۲۵ کندل به جلو؛ ناحیه بین آن‌ها با هیستوگرام کم‌رنگ نشان داده می‌شود
      line(toLine(candles, ic.leadA, ic.shift, barMs), "rgba(52,211,153,0.9)");
      line(toLine(candles, ic.leadB, ic.shift, barMs), "rgba(251,113,133,0.9)");
    }
    let pane = 1;
    if (on.has("rsi")) {
      const r = toLine(candles, I.rsi(closes));
      line(r, "#a78bfa", 2, pane);
      line(r.map((p) => ({ time: p.time, value: 70 })), css("short", 0.6), 1, pane, LineStyle.Dashed);
      line(r.map((p) => ({ time: p.time, value: 30 })), css("long", 0.6), 1, pane, LineStyle.Dashed);
      pane++;
    }
    if (on.has("macd")) {
      const m = I.macd(closes);
      const h = chart.addSeries(HistogramSeries, { priceLineVisible: false, lastValueVisible: false }, pane);
      h.setData(
        toLine(candles, m.hist).map((p) => ({ ...p, color: p.value >= 0 ? css("long", 0.6) : css("short", 0.6) })),
      );
      line(toLine(candles, m.line), "#38bdf8", 1, pane);
      line(toLine(candles, m.signal), "#f97316", 1, pane);
    }
    const panes = chart.panes();
    // ارتفاع نسبی پنل‌ها: نمودار اصلی بزرگ، RSI و MACD هم‌اندازه
    panes.forEach((p, i) => p.setStretchFactor(i === 0 ? height / 120 : 1));
    chart.timeScale().fitContent();
    return () => {
      chart.remove();
      chartRef.current = null;
    };
  }, [candles, closes, on, height]);

  return (
    <div dir="ltr">
      <div className="mb-2 flex flex-wrap gap-1.5" dir="rtl">
        {(Object.keys(INDICATOR_FA) as IndicatorKey[]).map((k) => (
          <button
            key={k}
            type="button"
            onClick={() => setOn((s) => { const n = new Set(s); if (n.has(k)) n.delete(k); else n.add(k); return n; })}
            className={cx(
              "rounded-lg border px-2.5 py-1 text-xs transition",
              on.has(k) ? "border-brand/60 bg-brand/15 text-ink" : "border-line text-muted hover:text-ink",
            )}
          >
            {INDICATOR_FA[k]}
          </button>
        ))}
      </div>
      <div ref={box} style={{ width: "100%" }} />
    </div>
  );
}
