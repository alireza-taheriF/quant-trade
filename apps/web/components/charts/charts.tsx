"use client";

import React, { useMemo, useRef, useState } from "react";
import type { Candle } from "../../lib/market";
import { cx, fmtPrice } from "../../lib/format";

/* همه نمودارها چپ‌به‌راست‌اند (زمان از چپ به راست)، حتی در صفحه راست‌به‌چپ. */

export function Sparkline({
  values,
  width = 96,
  height = 32,
  tone,
  fill = true,
  className,
}: {
  values: number[];
  width?: number;
  height?: number;
  tone?: "long" | "short" | "brand";
  fill?: boolean;
  className?: string;
}) {
  const id = useMemo(() => `sp${Math.random().toString(36).slice(2, 8)}`, []);
  if (values.length < 2) return null;
  const t = tone ?? (values[values.length - 1] >= values[0] ? "long" : "short");
  const color = `rgb(var(--${t}))`;
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = max - min || 1;
  const pts = values.map((v, i) => [(i / (values.length - 1)) * width, height - 2 - ((v - min) / span) * (height - 4)]);
  const d = pts.map((p, i) => `${i ? "L" : "M"}${p[0].toFixed(1)},${p[1].toFixed(1)}`).join("");
  return (
    <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} className={className} aria-hidden>
      {fill && (
        <>
          <defs>
            <linearGradient id={id} x1="0" x2="0" y1="0" y2="1">
              <stop offset="0" stopColor={color} stopOpacity="0.28" />
              <stop offset="1" stopColor={color} stopOpacity="0" />
            </linearGradient>
          </defs>
          <path d={`${d}L${width},${height}L0,${height}Z`} fill={`url(#${id})`} />
        </>
      )}
      <path d={d} fill="none" stroke={color} strokeWidth="1.6" strokeLinejoin="round" strokeLinecap="round" />
    </svg>
  );
}

export interface Series {
  name: string;
  values: number[];
  color: string;
  dashed?: boolean;
  area?: boolean;
}

export function LineChart({
  series,
  height = 240,
  labels,
  format = (v) => v.toFixed(2),
  baseline,
  className,
}: {
  series: Series[];
  height?: number;
  labels?: string[];
  format?: (v: number) => string;
  baseline?: number;
  className?: string;
}) {
  const ref = useRef<SVGSVGElement>(null);
  const [hover, setHover] = useState<number | null>(null);
  const W = 800;
  const H = height;
  const P = { t: 12, r: 64, b: 22, l: 8 };
  const n = Math.max(...series.map((s) => s.values.length));
  const all = series.flatMap((s) => s.values).concat(baseline !== undefined ? [baseline] : []);
  const min = Math.min(...all);
  const max = Math.max(...all);
  const pad = (max - min) * 0.08 || 1;
  const lo = min - pad;
  const hi = max + pad;
  const x = (i: number) => P.l + (i / Math.max(1, n - 1)) * (W - P.l - P.r);
  const y = (v: number) => P.t + (1 - (v - lo) / (hi - lo)) * (H - P.t - P.b);
  const ticks = Array.from({ length: 4 }, (_, i) => lo + ((hi - lo) * (i + 0.5)) / 4);

  const onMove = (e: React.PointerEvent) => {
    const r = ref.current?.getBoundingClientRect();
    if (!r) return;
    const px = ((e.clientX - r.left) / r.width) * W;
    const i = Math.round(((px - P.l) / (W - P.l - P.r)) * (n - 1));
    setHover(Math.max(0, Math.min(n - 1, i)));
  };

  return (
    <div className={cx("relative w-full", className)} dir="ltr">
      <svg
        ref={ref}
        viewBox={`0 0 ${W} ${H}`}
        preserveAspectRatio="none"
        className="block h-auto w-full touch-none"
        style={{ height }}
        onPointerMove={onMove}
        onPointerLeave={() => setHover(null)}
        role="img"
      >
        {ticks.map((t) => (
          <g key={t}>
            <line x1={P.l} x2={W - P.r} y1={y(t)} y2={y(t)} stroke="rgb(var(--line))" strokeDasharray="3 5" vectorEffect="non-scaling-stroke" />
          </g>
        ))}
        {baseline !== undefined && (
          <line x1={P.l} x2={W - P.r} y1={y(baseline)} y2={y(baseline)} stroke="rgb(var(--muted))" strokeOpacity=".5" vectorEffect="non-scaling-stroke" />
        )}
        {series.map((s) => {
          const d = s.values.map((v, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(v).toFixed(1)}`).join("");
          return (
            <g key={s.name}>
              {s.area && (
                <path d={`${d}L${x(s.values.length - 1)},${H - P.b}L${x(0)},${H - P.b}Z`} fill={s.color} fillOpacity="0.1" />
              )}
              <path
                d={d}
                fill="none"
                stroke={s.color}
                strokeWidth="2"
                strokeDasharray={s.dashed ? "5 5" : undefined}
                vectorEffect="non-scaling-stroke"
                strokeLinejoin="round"
              />
            </g>
          );
        })}
        {hover !== null && (
          <line x1={x(hover)} x2={x(hover)} y1={P.t} y2={H - P.b} stroke="rgb(var(--muted))" strokeOpacity=".6" vectorEffect="non-scaling-stroke" />
        )}
      </svg>
      {/* برچسب محور عمودی به‌صورت HTML تا با کشیدگی SVG تغییر شکل ندهد */}
      <div className="pointer-events-none absolute inset-y-0 right-0 w-16">
        {ticks.map((t) => (
          <div key={t} className="absolute right-1 -translate-y-1/2 text-[10px] text-muted num" style={{ top: `${(y(t) / H) * 100}%` }}>
            {format(t)}
          </div>
        ))}
      </div>
      {labels && labels.length > 1 && (
        <div className="mt-1 flex justify-between pr-16 text-[10px] text-muted">
          <span>{labels[0]}</span>
          <span>{labels[Math.floor(labels.length / 2)]}</span>
          <span>{labels[labels.length - 1]}</span>
        </div>
      )}
      {hover !== null && (
        <div
          className="pointer-events-none absolute top-2 z-10 min-w-[140px] rounded-xl border border-line bg-surface/95 p-2.5 text-[11px] shadow-pop backdrop-blur"
          style={{ left: `${Math.min(70, Math.max(2, (x(hover) / W) * 100 - 8))}%` }}
          dir="rtl"
        >
          {labels?.[hover] && <div className="mb-1 text-muted">{labels[hover]}</div>}
          {series.map((s) => (
            <div key={s.name} className="flex items-center justify-between gap-3">
              <span className="flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-full" style={{ background: s.color }} />
                {s.name}
              </span>
              <span className="num font-semibold">{s.values[hover] !== undefined ? format(s.values[hover]) : "—"}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export interface Level {
  price: number;
  label: string;
  tone: "long" | "short" | "brand" | "muted" | "warn";
}

export function CandleChart({
  candles,
  levels = [],
  zone,
  height = 320,
}: {
  candles: Candle[];
  levels?: Level[];
  zone?: { low: number; high: number };
  height?: number;
}) {
  const ref = useRef<SVGSVGElement>(null);
  const [hover, setHover] = useState<number | null>(null);
  const W = 900;
  const H = height;
  const P = { t: 10, r: 86, b: 10, l: 6 };
  const prices = candles.flatMap((c) => [c.h, c.l]).concat(levels.map((l) => l.price));
  if (zone) prices.push(zone.low, zone.high);
  const min = Math.min(...prices);
  const max = Math.max(...prices);
  const pad = (max - min) * 0.04;
  const lo = min - pad;
  const hi = max + pad;
  const n = candles.length;
  const cw = (W - P.l - P.r) / n;
  const x = (i: number) => P.l + i * cw + cw / 2;
  const y = (v: number) => P.t + (1 - (v - lo) / (hi - lo)) * (H - P.t - P.b);

  const onMove = (e: React.PointerEvent) => {
    const r = ref.current?.getBoundingClientRect();
    if (!r) return;
    const px = ((e.clientX - r.left) / r.width) * W;
    setHover(Math.max(0, Math.min(n - 1, Math.floor((px - P.l) / cw))));
  };
  const hc = hover !== null ? candles[hover] : null;
  const toneColor = (t: Level["tone"]) => `rgb(var(--${t === "muted" ? "muted" : t}))`;

  return (
    <div className="relative w-full" dir="ltr">
      <svg
        ref={ref}
        viewBox={`0 0 ${W} ${H}`}
        preserveAspectRatio="none"
        className="block w-full touch-none"
        style={{ height }}
        onPointerMove={onMove}
        onPointerLeave={() => setHover(null)}
        role="img"
        aria-label="نمودار شمعی"
      >
        {zone && (
          <rect x={P.l} width={W - P.l - P.r} y={y(zone.high)} height={Math.max(2, y(zone.low) - y(zone.high))} fill="rgb(var(--brand))" fillOpacity="0.1" />
        )}
        {candles.map((c, i) => {
          const up = c.c >= c.o;
          const col = up ? "rgb(var(--long))" : "rgb(var(--short))";
          const top = y(Math.max(c.o, c.c));
          const bh = Math.max(1, Math.abs(y(c.o) - y(c.c)));
          return (
            <g key={c.t} opacity={hover === null || hover === i ? 1 : 0.75}>
              <line x1={x(i)} x2={x(i)} y1={y(c.h)} y2={y(c.l)} stroke={col} vectorEffect="non-scaling-stroke" />
              <rect x={x(i) - cw * 0.34} width={cw * 0.68} y={top} height={bh} fill={col} rx="0.6" />
            </g>
          );
        })}
        {levels.map((l) => (
          <line
            key={l.label}
            x1={P.l}
            x2={W - P.r}
            y1={y(l.price)}
            y2={y(l.price)}
            stroke={toneColor(l.tone)}
            strokeDasharray={l.tone === "muted" ? "2 4" : "6 5"}
            strokeOpacity=".85"
            vectorEffect="non-scaling-stroke"
          />
        ))}
      </svg>
      <div className="pointer-events-none absolute inset-y-0 right-0 w-[86px]">
        {levels.map((l) => (
          <div
            key={l.label}
            className="absolute right-0 -translate-y-1/2 rounded-md px-1.5 py-0.5 text-[10px] font-semibold text-white num"
            style={{ top: `${(y(l.price) / H) * 100}%`, background: toneColor(l.tone) }}
          >
            {l.label} {fmtPrice(l.price)}
          </div>
        ))}
      </div>
      {hc && (
        <div className="pointer-events-none absolute left-2 top-2 rounded-lg border border-line bg-surface/95 px-2.5 py-1.5 text-[10px] shadow-pop num">
          O {fmtPrice(hc.o)} · H {fmtPrice(hc.h)} · L {fmtPrice(hc.l)} · C {fmtPrice(hc.c)}
        </div>
      )}
    </div>
  );
}

export function Gauge({ value, size = 168, label }: { value: number; size?: number; label?: string }) {
  const r = 70;
  const cx0 = 90;
  const cy0 = 86;
  const ang = Math.PI * (1 - Math.max(0, Math.min(100, value)) / 100);
  const px = cx0 + r * Math.cos(ang);
  const py = cy0 - r * Math.sin(ang);
  const seg = (a: number, b: number, color: string) => {
    const a0 = Math.PI * (1 - a / 100);
    const a1 = Math.PI * (1 - b / 100);
    return (
      <path
        d={`M${cx0 + r * Math.cos(a0)},${cy0 - r * Math.sin(a0)} A${r},${r} 0 0 1 ${cx0 + r * Math.cos(a1)},${cy0 - r * Math.sin(a1)}`}
        stroke={color}
        strokeWidth="12"
        fill="none"
        strokeLinecap="butt"
      />
    );
  };
  return (
    <svg viewBox="0 0 180 100" width={size} height={(size * 100) / 180} role="img" aria-label={label}>
      {seg(0, 24.5, "rgb(var(--short))")}
      {seg(25.5, 44.5, "rgb(var(--short) / .55)")}
      {seg(45.5, 54.5, "rgb(var(--muted) / .6)")}
      {seg(55.5, 74.5, "rgb(var(--long) / .55)")}
      {seg(75.5, 100, "rgb(var(--long))")}
      <line x1={cx0} y1={cy0} x2={px} y2={py} stroke="rgb(var(--ink))" strokeWidth="3" strokeLinecap="round" />
      <circle cx={cx0} cy={cy0} r="6" fill="rgb(var(--ink))" />
    </svg>
  );
}

export function Ring({ value, size = 76, stroke = 8, color, children }: { value: number; size?: number; stroke?: number; color?: string; children?: React.ReactNode }) {
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const col = color ?? (value >= 70 ? "rgb(var(--long))" : value >= 55 ? "rgb(var(--brand))" : value >= 45 ? "rgb(var(--warn))" : "rgb(var(--short))");
  return (
    <div className="relative grid shrink-0 place-items-center" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90" aria-hidden>
        <circle cx={size / 2} cy={size / 2} r={r} stroke="rgb(var(--line))" strokeWidth={stroke} fill="none" />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          stroke={col}
          strokeWidth={stroke}
          fill="none"
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={c * (1 - Math.max(0, Math.min(100, value)) / 100)}
          style={{ transition: "stroke-dashoffset .6s ease" }}
        />
      </svg>
      <div className="absolute inset-0 grid place-items-center text-center">{children}</div>
    </div>
  );
}

export function Radar({ values, labels, size = 220, compare }: { values: number[]; labels: string[]; size?: number; compare?: number[] }) {
  const c = size / 2;
  const r = size / 2 - 34;
  const n = values.length;
  const pt = (i: number, v: number) => {
    const a = -Math.PI / 2 + (i * 2 * Math.PI) / n;
    return [c + Math.cos(a) * r * (v / 100), c + Math.sin(a) * r * (v / 100)];
  };
  const poly = (vals: number[]) => vals.map((v, i) => pt(i, v).join(",")).join(" ");
  return (
    <svg viewBox={`0 0 ${size} ${size}`} width="100%" style={{ maxWidth: size }} role="img" aria-label="نمودار راداری فاکتورها">
      {[25, 50, 75, 100].map((g) => (
        <polygon key={g} points={poly(Array(n).fill(g))} fill="none" stroke="rgb(var(--line))" />
      ))}
      {values.map((_, i) => {
        const [x2, y2] = pt(i, 100);
        return <line key={i} x1={c} y1={c} x2={x2} y2={y2} stroke="rgb(var(--line))" />;
      })}
      {compare && <polygon points={poly(compare)} fill="rgb(var(--muted) / .08)" stroke="rgb(var(--muted))" strokeDasharray="4 4" />}
      <polygon points={poly(values)} fill="rgb(var(--brand) / .18)" stroke="rgb(var(--brand))" strokeWidth="2" />
      {values.map((v, i) => {
        const [px, py] = pt(i, v);
        return <circle key={i} cx={px} cy={py} r="3.5" fill="rgb(var(--brand))" />;
      })}
      {labels.map((l, i) => {
        const [lx, ly] = pt(i, 128);
        return (
          <text key={l} x={lx} y={ly} textAnchor="middle" dominantBaseline="middle" fontSize="11" fill="rgb(var(--muted))" fontFamily="Vazirmatn">
            {l}
          </text>
        );
      })}
    </svg>
  );
}
