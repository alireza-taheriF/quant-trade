/** قالب‌بندی عدد، قیمت و درصد با ارقام فارسی. */

const cache = new Map<string, Intl.NumberFormat>();
function nf(min: number, max: number, extra: Intl.NumberFormatOptions = {}): Intl.NumberFormat {
  const key = `${min}:${max}:${JSON.stringify(extra)}`;
  let f = cache.get(key);
  if (!f) {
    f = new Intl.NumberFormat("fa-IR", { minimumFractionDigits: min, maximumFractionDigits: max, ...extra });
    cache.set(key, f);
  }
  return f;
}

export function faNum(n: number, maxDigits = 0, minDigits = 0): string {
  if (!Number.isFinite(n)) return "—";
  return nf(minDigits, maxDigits).format(n);
}

/** تعداد اعشار قیمت بر اساس بزرگی آن، مثل صرافی‌ها. */
export function priceDecimals(p: number): number {
  const a = Math.abs(p);
  if (a >= 1000) return 1;
  if (a >= 100) return 2;
  if (a >= 1) return 3;
  if (a >= 0.01) return 5;
  if (a >= 0.0001) return 7;
  return 9;
}

export function fmtPrice(p: number): string {
  if (!Number.isFinite(p)) return "—";
  const d = priceDecimals(p);
  return nf(0, d).format(p);
}

export function roundPrice(p: number): number {
  const d = priceDecimals(p);
  const m = 10 ** d;
  return Math.round(p * m) / m;
}

export function fmtUsd(n: number, digits = 2): string {
  if (!Number.isFinite(n)) return "—";
  return `${nf(0, digits).format(n)}$`;
}

export function fmtSignedUsd(n: number, digits = 2): string {
  if (!Number.isFinite(n)) return "—";
  const sign = n > 0 ? "+" : n < 0 ? "−" : "";
  return `${sign}${nf(0, digits).format(Math.abs(n))}$`;
}

export function fmtPct(n: number, digits = 1, signed = false): string {
  if (!Number.isFinite(n)) return "—";
  const sign = signed ? (n > 0 ? "+" : n < 0 ? "−" : "") : n < 0 ? "−" : "";
  return `${sign}${nf(0, digits).format(Math.abs(n))}٪`;
}

export function fmtCompact(n: number): string {
  if (!Number.isFinite(n)) return "—";
  return new Intl.NumberFormat("fa-IR", { notation: "compact", maximumFractionDigits: 1 }).format(n);
}

export function fmtDate(d: Date | string | number, withTime = false): string {
  const date = new Date(d);
  return new Intl.DateTimeFormat("fa-IR-u-ca-persian", {
    year: "numeric",
    month: "short",
    day: "numeric",
    ...(withTime ? { hour: "2-digit", minute: "2-digit" } : {}),
  }).format(date);
}

export function fmtRelative(ts: number, now = Date.now()): string {
  const s = Math.round((now - ts) / 1000);
  if (s < 60) return "همین الان";
  const m = Math.round(s / 60);
  if (m < 60) return `${faNum(m)} دقیقه پیش`;
  const h = Math.round(m / 60);
  if (h < 24) return `${faNum(h)} ساعت پیش`;
  return `${faNum(Math.round(h / 24))} روز پیش`;
}

export function cx(...parts: Array<string | false | null | undefined>): string {
  return parts.filter(Boolean).join(" ");
}
