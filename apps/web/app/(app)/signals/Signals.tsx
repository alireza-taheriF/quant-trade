"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { ArrowDownUp, Search, SlidersHorizontal, Star } from "lucide-react";
import { useAnalyses } from "../../../lib/hooks";
import { useStore } from "../../../lib/store";
import { CATEGORY_FA } from "../../../lib/universe";
import type { Direction, Horizon } from "../../../lib/engine";
import { HORIZON_META } from "../../../lib/market";
import { cx, faNum, fmtPct, fmtPrice } from "../../../lib/format";
import { Button, DirectionBadge, Empty, PageHeader, ScoreBar, Segmented, Slider } from "../../../components/ui/primitives";
import { CoinIcon } from "../../../components/ui/CoinIcon";
import { Sparkline } from "../../../components/charts/charts";

type SortKey = "winrate" | "score" | "change" | "rank";

export function Signals() {
  const { account } = useStore();
  const [horizon, setHorizon] = useState<Horizon>(account.defaultHorizon);
  const [dir, setDir] = useState<"ALL" | Direction>("ALL");
  const [q, setQ] = useState("");
  const [cat, setCat] = useState("ALL");
  const [minConf, setMinConf] = useState(0);
  const [sort, setSort] = useState<SortKey>("winrate");
  const [onlyWatch, setOnlyWatch] = useState(false);
  const [showFilters, setShowFilters] = useState(false);
  const [limit, setLimit] = useState(40);
  const all = useAnalyses(horizon);

  const cats = useMemo(() => Array.from(new Set(all.map((a) => a.coin.category))), [all]);

  const rows = useMemo(() => {
    const term = q.trim().toLowerCase();
    return all
      .filter((a) => dir === "ALL" || a.signal.direction === dir)
      .filter((a) => cat === "ALL" || a.coin.category === cat)
      .filter((a) => minConf === 0 || (a.signal.winRate ?? 0) >= minConf)
      .filter((a) => !onlyWatch || account.watchlist.includes(a.coin.symbol))
      .filter((a) => !term || a.coin.symbol.toLowerCase().includes(term) || a.coin.name.includes(q.trim()))
      .sort((x, y) => {
        if (sort === "rank") return x.coin.rank - y.coin.rank;
        if (sort === "change") return y.coin.change24h - x.coin.change24h;
        if (sort === "score") return Math.abs(y.signal.totalScore - 50) - Math.abs(x.signal.totalScore - 50);
        const act = Number(y.signal.actionable) - Number(x.signal.actionable);
        return act || (y.signal.winRate ?? 0) - (x.signal.winRate ?? 0);
      });
  }, [all, dir, cat, minConf, onlyWatch, q, sort, account.watchlist]);

  const counts = useMemo(
    () => ({
      LONG: all.filter((a) => a.signal.direction === "LONG").length,
      SHORT: all.filter((a) => a.signal.direction === "SHORT").length,
      NEUTRAL: all.filter((a) => a.signal.direction === "NEUTRAL").length,
    }),
    [all]
  );

  return (
    <div>
      <PageHeader
        eyebrow="موتور تحلیل ۵لایه"
        title="سیگنال‌های ۲۰۰ رمزارز برتر"
        subtitle={`${HORIZON_META[horizon].label} • تایم‌فریم ${HORIZON_META[horizon].tf} • استیبل‌کوین‌ها حذف شده‌اند.`}
        actions={
          <Segmented
            value={horizon}
            onChange={setHorizon}
            options={[
              { value: "SHORT_TERM", label: "نوسان‌گیری" },
              { value: "LONG_TERM", label: "بلندمدت" },
            ]}
          />
        }
      />

      <div className="card mb-4 p-3 sm:p-4">
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative min-w-[200px] flex-1">
            <Search size={16} className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-muted" />
            <input className="input pr-9" placeholder="جستجوی نام یا نماد…" value={q} onChange={(e) => setQ(e.target.value)} />
          </div>
          <Segmented
            value={dir}
            onChange={setDir}
            options={[
              { value: "ALL", label: `همه ${faNum(all.length)}` },
              { value: "LONG", label: `لانگ ${faNum(counts.LONG)}` },
              { value: "SHORT", label: `شورت ${faNum(counts.SHORT)}` },
              { value: "NEUTRAL", label: `خنثی ${faNum(counts.NEUTRAL)}` },
            ]}
          />
          <Button variant={showFilters ? "secondary" : "outline"} onClick={() => setShowFilters((v) => !v)}>
            <SlidersHorizontal size={16} /> فیلتر
          </Button>
          <Button variant={onlyWatch ? "secondary" : "outline"} onClick={() => setOnlyWatch((v) => !v)} aria-pressed={onlyWatch}>
            <Star size={16} className={onlyWatch ? "fill-warn text-warn" : ""} /> دیده‌بان
          </Button>
        </div>
        {showFilters && (
          <div className="mt-4 grid gap-4 border-t border-line pt-4 sm:grid-cols-3">
            <div>
              <label className="label">دسته</label>
              <select className="input" value={cat} onChange={(e) => setCat(e.target.value)}>
                <option value="ALL">همه دسته‌ها</option>
                {cats.map((c) => (
                  <option key={c} value={c}>
                    {CATEGORY_FA[c] ?? c}
                  </option>
                ))}
              </select>
            </div>
            <Slider label="حداقل نرخ برد واقعی" value={minConf} onChange={setMinConf} min={0} max={65} step={1} display={minConf ? fmtPct(minConf, 0) : "همه"} hint="سهم سیگنال‌های مشابه در ۱۲ ماه اخیر که قبل از حد ضرر به حد سود ۱ رسیدند. ۵۰٪ یعنی شانس." />
            <div>
              <label className="label">مرتب‌سازی</label>
              <select className="input" value={sort} onChange={(e) => setSort(e.target.value as SortKey)}>
                <option value="winrate">بیشترین نرخ برد واقعی</option>
                <option value="score">قوی‌ترین سیگنال</option>
                <option value="change">بیشترین رشد ۲۴ ساعته</option>
                <option value="rank">رتبه بازار</option>
              </select>
            </div>
          </div>
        )}
      </div>

      {rows.length === 0 ? (
        <Empty icon={<Search />} title="کوینی با این فیلترها پیدا نشد" body="فیلتر جهت یا حداقل دقت را کمتر کنید." />
      ) : (
        <>
          {/* جدول دسکتاپ */}
          <div className="card hidden overflow-hidden md:block">
            <table className="w-full text-sm">
              <thead className="border-b border-line bg-surface-2/60 text-[11px] text-muted">
                <tr>
                  <th className="px-4 py-3 text-right font-semibold">رمزارز</th>
                  <th className="px-3 py-3 text-right font-semibold">قیمت</th>
                  <th className="px-3 py-3 text-right font-semibold">
                    <button className="inline-flex items-center gap-1" onClick={() => setSort("change")}>
                      ۲۴ ساعت <ArrowDownUp size={11} />
                    </button>
                  </th>
                  <th className="hidden px-3 py-3 text-right font-semibold lg:table-cell">۷ روز</th>
                  <th className="px-3 py-3 text-right font-semibold">جهت</th>
                  <th className="px-3 py-3 text-right font-semibold">
                    <button className="inline-flex items-center gap-1" onClick={() => setSort("score")}>
                      امتیاز ۵لایه <ArrowDownUp size={11} />
                    </button>
                  </th>
                  <th className="px-3 py-3 text-right font-semibold">
                    <button className="inline-flex items-center gap-1" onClick={() => setSort("winrate")}>
                      نرخ برد واقعی <ArrowDownUp size={11} />
                    </button>
                  </th>
                  <th className="hidden px-4 py-3 text-right font-semibold xl:table-cell">رنج ورود</th>
                </tr>
              </thead>
              <tbody>
                {rows.slice(0, limit).map((a) => {
                  const s = a.signal;
                  const perDay = 24 / a.history.barHours;
                  const spark = a.history.candles.slice(-Math.round(7 * perDay)).map((c) => c.c);
                  return (
                    <tr key={a.coin.symbol} className="group border-b border-line/60 transition last:border-0 hover:bg-surface-2/50">
                      <td className="px-4 py-2.5">
                        <Link href={`/coins/${a.coin.symbol}`} className="flex items-center gap-3">
                          <span className="num w-6 text-[11px] text-muted">{faNum(a.coin.rank)}</span>
                          <CoinIcon symbol={a.coin.symbol} size={30} />
                          <span>
                            <span className="block font-bold group-hover:text-brand">{a.coin.symbol}</span>
                            <span className="block text-[11px] text-muted">{a.coin.name}</span>
                          </span>
                        </Link>
                      </td>
                      <td className="num px-3 font-semibold">{fmtPrice(a.coin.price)}</td>
                      <td className={cx("num px-3 font-semibold", a.coin.change24h >= 0 ? "text-long" : "text-short")}>{fmtPct(a.coin.change24h, 2, true)}</td>
                      <td className="hidden px-3 lg:table-cell">
                        <Sparkline values={spark} width={84} height={28} />
                      </td>
                      <td className="px-3">
                        <DirectionBadge d={s.direction} />
                      </td>
                      <td className="px-3">
                        <div className="flex w-28 items-center gap-2">
                          <span className="num w-8 text-xs font-bold">{faNum(s.totalScore, 0)}</span>
                          <ScoreBar value={s.totalScore} />
                        </div>
                      </td>
                      <td className="px-3">
                        <span className={cx("num font-bold", s.winRate === null ? "text-muted" : s.winRate >= 55 ? "text-long" : s.winRate < 50 ? "text-short" : "text-ink")}>
                          {s.winRate === null ? "—" : fmtPct(s.winRate, 0)}
                        </span>
                        {s.winRate !== null && <span className="num mr-1 text-[10px] text-muted">({faNum(s.winRateN)})</span>}
                      </td>
                      <td className="num hidden px-4 text-xs text-muted xl:table-cell">
                        {s.actionable ? `${fmtPrice(s.range.entryLow)} – ${fmtPrice(s.range.entryHigh)}` : "—"}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* کارت موبایل */}
          <div className="space-y-2 md:hidden">
            {rows.slice(0, limit).map((a) => (
              <Link key={a.coin.symbol} href={`/coins/${a.coin.symbol}`} className="card flex items-center gap-3 p-3">
                <CoinIcon symbol={a.coin.symbol} size={36} />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <span className="font-bold">{a.coin.symbol}</span>
                    <DirectionBadge d={a.signal.direction} />
                  </div>
                  <div className="num mt-0.5 text-xs text-muted">
                    {fmtPrice(a.coin.price)}$ <span className={a.coin.change24h >= 0 ? "text-long" : "text-short"}>{fmtPct(a.coin.change24h, 1, true)}</span>
                  </div>
                </div>
                <div className="text-left">
                  <div className="num text-sm font-extrabold">{a.signal.winRate === null ? "—" : fmtPct(a.signal.winRate, 0)}</div>
                  <div className="text-[10px] text-muted">نرخ برد واقعی</div>
                </div>
              </Link>
            ))}
          </div>

          {rows.length > limit && (
            <div className="mt-4 text-center">
              <Button variant="secondary" onClick={() => setLimit((l) => l + 40)}>
                نمایش بیشتر ({faNum(rows.length - limit)} کوین دیگر)
              </Button>
            </div>
          )}
        </>
      )}
    </div>
  );
}
