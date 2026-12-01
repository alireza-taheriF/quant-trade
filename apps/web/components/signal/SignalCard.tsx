import Link from "next/link";
import type { Analysis } from "../../lib/universe";
import { faNum, fmtPct, fmtPrice } from "../../lib/format";
import { CoinIcon } from "../ui/CoinIcon";
import { DirectionBadge } from "../ui/primitives";
import { Ring } from "../charts/charts";

export function SignalCard({ a }: { a: Analysis }) {
  const s = a.signal;
  return (
    <Link
      href={`/coins/${a.coin.symbol}`}
      className="group block rounded-2xl border border-line bg-surface-2/40 p-3.5 transition hover:-translate-y-0.5 hover:border-brand/40 hover:bg-surface-2"
    >
      <div className="flex items-center gap-2.5">
        <CoinIcon symbol={a.coin.symbol} size={34} />
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5">
            <span className="font-bold">{a.coin.symbol}</span>
            <DirectionBadge d={s.direction} />
          </div>
          <div className="num text-[11px] text-muted">{fmtPrice(a.coin.price)}$</div>
        </div>
        <Ring value={s.winRate ?? 0} size={44} stroke={5} color={s.winRate !== null && s.winRate >= 55 ? "rgb(var(--long))" : s.winRate !== null && s.winRate < 50 ? "rgb(var(--short))" : "rgb(var(--muted))"}>
          <span className="num text-[11px] font-extrabold" title="نرخ برد واقعی سیگنال‌های مشابه">{s.winRate === null ? "—" : faNum(s.winRate, 0)}</span>
        </Ring>
      </div>
      <div className="mt-3 grid grid-cols-3 gap-1.5 text-[10px]">
        <div className="rounded-lg bg-brand/10 p-1.5 text-center">
          <div className="text-muted">ورود</div>
          <div className="num font-bold text-ink">{fmtPrice((s.range.entryLow + s.range.entryHigh) / 2)}</div>
        </div>
        <div className="rounded-lg bg-long/10 p-1.5 text-center">
          <div className="text-muted">TP2</div>
          <div className="num font-bold text-long">{fmtPct(((s.range.tp2 - s.range.current) / s.range.current) * 100, 1, true)}</div>
        </div>
        <div className="rounded-lg bg-short/10 p-1.5 text-center">
          <div className="text-muted">SL</div>
          <div className="num font-bold text-short">{fmtPct(((s.range.stopLoss - s.range.current) / s.range.current) * 100, 1, true)}</div>
        </div>
      </div>
    </Link>
  );
}
