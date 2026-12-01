import type { Signal } from "../../lib/engine";
import { cx, fmtPct, fmtPrice } from "../../lib/format";

export function RangeLadder({ s }: { s: Signal }) {
  const r = s.range;
  const short = s.direction === "SHORT";
  const pct = (p: number) => ((p - r.current) / r.current) * 100;
  const rows = [
    { k: "TP3", label: "حد سود ۳", p: r.tp3, tone: "long" },
    { k: "TP2", label: "حد سود ۲", p: r.tp2, tone: "long" },
    { k: "TP1", label: "حد سود ۱", p: r.tp1, tone: "long" },
    { k: "ENTRY", label: "رنج ورود", p: (r.entryLow + r.entryHigh) / 2, tone: "brand" },
    { k: "SL", label: "حد ضرر", p: r.stopLoss, tone: "short" },
  ].sort((a, b) => b.p - a.p);

  return (
    <div className="relative self-start">
      <div className="absolute bottom-3 right-[7px] top-3 w-0.5 rounded-full bg-gradient-to-b from-long/60 via-brand/60 to-short/60" style={short ? { transform: "scaleY(-1)" } : undefined} />
      <ul className="space-y-1.5">
        {rows.map((row) => (
          <li key={row.k} className="relative flex items-center gap-3 pr-6">
            <span
              className={cx(
                "absolute right-0 h-4 w-4 rounded-full border-[3px] border-surface",
                row.tone === "long" ? "bg-long" : row.tone === "short" ? "bg-short" : "bg-brand"
              )}
            />
            <div
              className={cx(
                "flex flex-1 items-center justify-between rounded-xl border px-3 py-2",
                row.k === "ENTRY" ? "border-brand/40 bg-brand/10" : "border-line bg-surface-2/60"
              )}
            >
              <span className="text-xs font-semibold">
                {row.label}
                {row.k === "ENTRY" && (
                  <span className="num mr-2 text-[11px] font-normal text-muted">
                    {fmtPrice(r.entryLow)} – {fmtPrice(r.entryHigh)}
                  </span>
                )}
              </span>
              <span className="flex items-center gap-2">
                <span className="num text-[13px] font-bold">{fmtPrice(row.p)}</span>
                {row.k !== "ENTRY" && (
                  <span className={cx("num w-14 text-left text-[11px]", pct(row.p) >= 0 ? "text-long" : "text-short")}>
                    {fmtPct(pct(row.p), 1, true)}
                  </span>
                )}
              </span>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
