"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { useCoins } from "../../lib/hooks";
import { useStore } from "../../lib/store";
import { analyze } from "../../lib/universe";
import { FACTOR_KEYS, FACTOR_META } from "../../lib/engine";
import { faNum, fmtPct, fmtPrice } from "../../lib/format";
import { CoinIcon } from "../ui/CoinIcon";
import { DirectionBadge, ScoreBar } from "../ui/primitives";
import { Ring } from "../charts/charts";

const PICKS = ["BTC", "ETH", "SOL", "HYPE", "SUI"];

export function LivePreview() {
  const coins = useCoins();
  const { market } = useStore();
  const [sym, setSym] = useState("BTC");
  const a = useMemo(() => {
    const c = coins.find((x) => x.symbol === sym);
    return c ? analyze(c, "SHORT_TERM", market.fearGreed.value) : null;
  }, [coins, sym, market.fearGreed.value]);
  if (!a) return null;
  const s = a.signal;
  return (
    <div className="relative">
      <div className="pointer-events-none absolute -inset-6 rounded-[2rem] bg-gradient-to-br from-brand/25 via-info/10 to-transparent blur-2xl" />
      <div className="relative rounded-3xl border border-line bg-surface/90 p-4 shadow-pop backdrop-blur sm:p-5">
        <div className="mb-4 flex gap-1.5 overflow-x-auto pb-1">
          {PICKS.map((p) => (
            <button
              key={p}
              onClick={() => setSym(p)}
              className={`rounded-full border px-3 py-1 text-xs font-bold transition ${p === sym ? "border-brand bg-brand/15 text-brand" : "border-line text-muted hover:text-ink"}`}
            >
              {p}
            </button>
          ))}
        </div>
        <div className="flex items-center gap-3">
          <CoinIcon symbol={s.symbol} size={42} />
          <div className="flex-1">
            <div className="flex items-center gap-2">
              <span className="text-lg font-extrabold">{s.symbol}/USDT</span>
              <DirectionBadge d={s.direction} size="lg" />
            </div>
            <div className="num text-sm text-muted">{fmtPrice(a.coin.price)}$ • نوسان‌گیری ۴ساعته</div>
          </div>
          <Ring value={s.winRate ?? 0} size={64} stroke={6} color={s.winRate !== null && s.winRate >= 55 ? "rgb(var(--long))" : "rgb(var(--muted))"}>
            <div className="leading-none">
              <div className="num text-sm font-extrabold">{s.winRate === null ? "—" : `${faNum(s.winRate, 0)}٪`}</div>
              <div className="mt-0.5 text-[8px] text-muted">نرخ برد واقعی</div>
            </div>
          </Ring>
        </div>
        <div className="mt-4 grid grid-cols-5 gap-1.5 text-center text-[10px]">
          {[
            ["ورود", (s.range.entryLow + s.range.entryHigh) / 2, "text-brand"],
            ["TP1", s.range.tp1, "text-long"],
            ["TP2", s.range.tp2, "text-long"],
            ["TP3", s.range.tp3, "text-long"],
            ["SL", s.range.stopLoss, "text-short"],
          ].map(([l, v, c]) => (
            <div key={l as string} className="rounded-xl bg-surface-2 px-1 py-2">
              <div className="text-muted">{l}</div>
              <div className={`num mt-0.5 font-bold ${c}`}>{fmtPrice(v as number)}</div>
            </div>
          ))}
        </div>
        <div className="mt-4 space-y-2">
          {FACTOR_KEYS.map((k) => (
            <div key={k} className="flex items-center gap-3 text-[11px]">
              <span className="w-16 shrink-0 text-muted">{FACTOR_META[k].short}</span>
              <ScoreBar value={s.factors[k]} />
              <span className="num w-6 text-left font-bold">{faNum(s.factors[k], 0)}</span>
            </div>
          ))}
        </div>
        <Link href={`/coins/${s.symbol}`} className="mt-4 block rounded-xl bg-surface-2 py-2.5 text-center text-xs font-bold text-brand transition hover:bg-line/60">
          تحلیل کامل و ماشین‌حساب ←
        </Link>
        <p className="mt-2 text-center text-[10px] text-muted">
          {market.source === "live" ? "قیمت زنده" : "داده نمونه"} • نسبت سود به ریسک تا TP2 {fmtPct(((s.range.tp2 - s.range.current) / s.range.current) * 100, 1, true)}
        </p>
      </div>
    </div>
  );
}
