"use client";

import React, { useEffect, useId, useRef } from "react";
import { Info, X } from "lucide-react";
import { cx } from "../../lib/format";
import type { Direction } from "../../lib/engine";

type Variant = "primary" | "secondary" | "ghost" | "danger" | "outline";
type Size = "sm" | "md" | "lg";

export function Button({
  variant = "primary",
  size = "md",
  className,
  children,
  ...rest
}: React.ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; size?: Size }) {
  const v: Record<Variant, string> = {
    primary: "bg-brand text-brand-ink hover:brightness-110 shadow-[0_8px_24px_-10px_rgb(var(--brand)/0.7)]",
    secondary: "bg-surface-2 text-ink hover:bg-line/70 border border-line",
    outline: "border border-line text-ink hover:border-brand/60 hover:text-brand",
    ghost: "text-muted hover:text-ink hover:bg-surface-2",
    danger: "bg-short text-white hover:brightness-110 shadow-[0_8px_24px_-10px_rgb(var(--short)/0.7)]",
  };
  const s: Record<Size, string> = {
    sm: "h-8 px-3 text-xs gap-1.5 rounded-lg",
    md: "h-10 px-4 text-sm gap-2 rounded-xl",
    lg: "h-12 px-6 text-[15px] gap-2 rounded-xl",
  };
  return (
    <button
      className={cx(
        "inline-flex select-none items-center justify-center whitespace-nowrap font-semibold transition active:scale-[.98] disabled:pointer-events-none disabled:opacity-45",
        v[variant],
        s[size],
        className
      )}
      {...rest}
    >
      {children}
    </button>
  );
}

export function Card({
  className,
  children,
  title,
  subtitle,
  action,
  pad = true,
  id,
}: {
  className?: string;
  children: React.ReactNode;
  title?: React.ReactNode;
  subtitle?: React.ReactNode;
  action?: React.ReactNode;
  pad?: boolean;
  id?: string;
}) {
  return (
    <section id={id} className={cx("card animate-fade-up", pad && "p-4 sm:p-5", className)}>
      {(title || action) && (
        <header className={cx("mb-4 flex flex-wrap items-start justify-between gap-3", !pad && "px-4 pt-4 sm:px-5 sm:pt-5")}>
          <div className="min-w-0">
            {title && <h2 className="text-[15px] font-bold text-ink">{title}</h2>}
            {subtitle && <p className="mt-1 text-xs leading-6 text-muted">{subtitle}</p>}
          </div>
          {action && <div className="shrink-0">{action}</div>}
        </header>
      )}
      {children}
    </section>
  );
}

export type Tone = "long" | "short" | "warn" | "info" | "brand" | "muted";

const toneCls: Record<Tone, string> = {
  long: "bg-long/10 text-long border-long/25",
  short: "bg-short/10 text-short border-short/25",
  warn: "bg-warn/10 text-warn border-warn/25",
  info: "bg-info/10 text-info border-info/25",
  brand: "bg-brand/10 text-brand border-brand/25",
  muted: "bg-surface-2 text-muted border-line",
};

export function Badge({ tone = "muted", className, children }: { tone?: Tone; className?: string; children: React.ReactNode }) {
  return (
    <span className={cx("inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-semibold", toneCls[tone], className)}>
      {children}
    </span>
  );
}

export const DIRECTION_FA: Record<Direction, string> = { LONG: "لانگ", SHORT: "شورت", NEUTRAL: "خنثی" };

export function DirectionBadge({ d, size = "sm" }: { d: Direction; size?: "sm" | "lg" }) {
  const tone: Tone = d === "LONG" ? "long" : d === "SHORT" ? "short" : "muted";
  return (
    <Badge tone={tone} className={size === "lg" ? "px-3 py-1 text-xs" : ""}>
      <span className={cx("h-1.5 w-1.5 rounded-full", d === "LONG" ? "bg-long" : d === "SHORT" ? "bg-short" : "bg-muted")} />
      {DIRECTION_FA[d]}
    </Badge>
  );
}

export function Segmented<T extends string>({
  value,
  onChange,
  options,
  size = "md",
  className,
}: {
  value: T;
  onChange: (v: T) => void;
  options: { value: T; label: React.ReactNode }[];
  size?: "sm" | "md";
  className?: string;
}) {
  return (
    <div role="tablist" className={cx("inline-flex rounded-xl border border-line bg-surface-2 p-1", className)}>
      {options.map((o) => (
        <button
          key={o.value}
          role="tab"
          aria-selected={o.value === value}
          onClick={() => onChange(o.value)}
          className={cx(
            "rounded-lg font-semibold transition",
            size === "sm" ? "px-2.5 py-1 text-[11px]" : "px-3.5 py-1.5 text-xs",
            o.value === value ? "bg-surface text-ink shadow-card" : "text-muted hover:text-ink"
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function Stat({
  label,
  value,
  sub,
  tone,
  className,
  hint,
}: {
  label: React.ReactNode;
  value: React.ReactNode;
  sub?: React.ReactNode;
  tone?: Tone;
  className?: string;
  hint?: string;
}) {
  const color = tone === "long" ? "text-long" : tone === "short" ? "text-short" : tone === "warn" ? "text-warn" : tone === "brand" ? "text-brand" : "text-ink";
  return (
    <div className={cx("rounded-xl border border-line bg-surface-2/60 p-3", className)}>
      <div className="flex items-center gap-1 text-[11px] font-medium text-muted">
        {label}
        {hint && <InfoTip text={hint} />}
      </div>
      <div className={cx("mt-1.5 text-lg font-bold leading-none", color)}>{value}</div>
      {sub && <div className="mt-1.5 text-[11px] text-muted">{sub}</div>}
    </div>
  );
}

export function InfoTip({ text }: { text: string }) {
  return (
    <span className="group relative inline-flex">
      <Info size={13} className="cursor-help text-muted/70" aria-label={text} tabIndex={0} />
      <span className="pointer-events-none absolute bottom-full right-1/2 z-50 mb-2 hidden w-56 max-w-[70vw] translate-x-1/2 rounded-xl border border-line bg-surface p-2.5 text-[11px] font-normal leading-5 text-ink shadow-pop group-hover:block group-focus-within:block">
        {text}
      </span>
    </span>
  );
}

export function Switch({ checked, onChange, label, disabled }: { checked: boolean; onChange: (v: boolean) => void; label?: string; disabled?: boolean }) {
  return (
    <button
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={cx(
        "relative h-6 w-11 shrink-0 rounded-full border transition disabled:opacity-50",
        checked ? "border-brand bg-brand" : "border-line bg-surface-2"
      )}
    >
      <span
        className={cx(
          "absolute top-0.5 h-[18px] w-[18px] rounded-full bg-white shadow transition-all",
          checked ? "right-[22px]" : "right-0.5"
        )}
      />
    </button>
  );
}

export function Slider({
  value,
  onChange,
  min = 0,
  max = 100,
  step = 1,
  label,
  display,
  hint,
  accent,
}: {
  value: number;
  onChange: (v: number) => void;
  min?: number;
  max?: number;
  step?: number;
  label?: React.ReactNode;
  display?: React.ReactNode;
  hint?: string;
  accent?: string;
}) {
  const id = useId();
  const pct = ((value - min) / (max - min)) * 100;
  return (
    <div>
      {label && (
        <div className="mb-2 flex items-center justify-between text-xs">
          <label htmlFor={id} className="flex items-center gap-1 font-medium text-ink">
            {label}
            {hint && <InfoTip text={hint} />}
          </label>
          <span className="num font-bold text-ink">{display ?? value}</span>
        </div>
      )}
      <input
        id={id}
        type="range"
        dir="ltr"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        className="w-full"
        style={{
          background: `linear-gradient(to right, ${accent ?? "rgb(var(--brand))"} ${pct}%, rgb(var(--line)) ${pct}%)`,
        }}
      />
    </div>
  );
}

export function ScoreBar({ value, tone }: { value: number; tone?: string }) {
  const color = tone ?? (value >= 60 ? "rgb(var(--long))" : value <= 40 ? "rgb(var(--short))" : "rgb(var(--warn))");
  return (
    <div className="h-1.5 w-full overflow-hidden rounded-full bg-line/70" dir="ltr">
      <div className="h-full rounded-full transition-all duration-500" style={{ width: `${Math.max(2, Math.min(100, value))}%`, background: color }} />
    </div>
  );
}

export function Modal({
  open,
  onClose,
  title,
  children,
  footer,
  size = "md",
}: {
  open: boolean;
  onClose: () => void;
  title: React.ReactNode;
  children: React.ReactNode;
  footer?: React.ReactNode;
  size?: "md" | "lg";
}) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    ref.current?.focus();
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
    };
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-[80] flex items-end justify-center sm:items-center" role="dialog" aria-modal="true">
      <div className="absolute inset-0 bg-black/55 backdrop-blur-sm" onClick={onClose} />
      <div
        ref={ref}
        tabIndex={-1}
        className={cx(
          "relative max-h-[92vh] w-full overflow-y-auto rounded-t-3xl border border-line bg-surface p-5 shadow-pop outline-none animate-fade-up sm:rounded-3xl sm:p-6",
          size === "lg" ? "sm:max-w-2xl" : "sm:max-w-md"
        )}
      >
        <div className="mb-4 flex items-center justify-between gap-3">
          <h3 className="text-base font-bold">{title}</h3>
          <button onClick={onClose} className="rounded-lg p-1.5 text-muted hover:bg-surface-2 hover:text-ink" aria-label="بستن">
            <X size={18} />
          </button>
        </div>
        {children}
        {footer && <div className="mt-5 flex flex-wrap justify-end gap-2">{footer}</div>}
      </div>
    </div>
  );
}

export function Empty({ icon, title, body, action }: { icon: React.ReactNode; title: string; body?: string; action?: React.ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-line px-6 py-10 text-center">
      <div className="mb-3 grid h-12 w-12 place-items-center rounded-2xl bg-brand/10 text-brand">{icon}</div>
      <div className="font-bold">{title}</div>
      {body && <p className="mt-1.5 max-w-sm text-xs leading-6 text-muted">{body}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function PageHeader({ title, subtitle, actions, eyebrow }: { title: string; subtitle?: React.ReactNode; actions?: React.ReactNode; eyebrow?: React.ReactNode }) {
  return (
    <div className="mb-5 flex flex-wrap items-end justify-between gap-3 sm:mb-6">
      <div className="min-w-0">
        {eyebrow && <div className="mb-1.5 text-xs font-semibold text-brand">{eyebrow}</div>}
        <h1 className="text-xl font-extrabold tracking-tight sm:text-2xl">{title}</h1>
        {subtitle && <p className="mt-1.5 max-w-2xl text-[13px] leading-6 text-muted">{subtitle}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

export function Notice({ tone = "info", icon, children, className }: { tone?: Tone; icon?: React.ReactNode; children: React.ReactNode; className?: string }) {
  return (
    <div className={cx("flex items-start gap-2.5 rounded-xl border p-3 text-xs leading-6", toneCls[tone], className)}>
      {icon && <span className="mt-0.5 shrink-0">{icon}</span>}
      <div className="text-ink/90">{children}</div>
    </div>
  );
}

export function KV({ k, v, className }: { k: React.ReactNode; v: React.ReactNode; className?: string }) {
  return (
    <div className={cx("flex items-center justify-between gap-3 py-2 text-[13px]", className)}>
      <span className="text-muted">{k}</span>
      <span className="font-semibold text-ink">{v}</span>
    </div>
  );
}

export function NumberField({
  label,
  value,
  onChange,
  suffix,
  min,
  step,
  hint,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  suffix?: string;
  min?: number;
  step?: number | string;
  hint?: string;
}) {
  const id = useId();
  return (
    <div>
      <label htmlFor={id} className="label flex items-center gap-1">
        {label}
        {hint && <InfoTip text={hint} />}
      </label>
      <div className="relative">
        <input
          id={id}
          dir="ltr"
          inputMode="decimal"
          type="number"
          min={min}
          step={step}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          className={cx("input num text-left", suffix && "pr-14")}
        />
        {suffix && <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-xs text-muted">{suffix}</span>}
      </div>
    </div>
  );
}
