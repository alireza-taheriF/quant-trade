"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { ArrowRight, Bot, Building2, CalendarClock, Newspaper, Star, TrendingUp, Zap } from "lucide-react";
import { useCoins } from "../../../../lib/hooks";
import { useStore } from "../../../../lib/store";
import { analyze, CATEGORY_FA } from "../../../../lib/universe";
import { DEFAULT_WEIGHTS, FACTOR_KEYS, FACTOR_META, normalizeWeights, type Horizon } from "../../../../lib/engine";
import { HORIZON_META } from "../../../../lib/market";
import { cx, faNum, fmtCompact, fmtPct, fmtPrice, fmtUsd } from "../../../../lib/format";
import { Badge, Button, Card, DirectionBadge, Empty, InfoTip, Notice, ScoreBar, Segmented } from "../../../../components/ui/primitives";
import { CoinIcon } from "../../../../components/ui/CoinIcon";
import { CandleChart, Radar } from "../../../../components/charts/charts";
import { LiveIndicatorCard } from "../../../../components/charts/LiveIndicatorCard";
import { RangeLadder } from "../../../../components/signal/RangeLadder";
import { Calculator } from "../../../../components/signal/Calculator";
import { WinRatePanel } from "../../../../components/signal/Confidence";

export function CoinDetail({ symbol }: { symbol: string }) {
  const coins = useCoins();
  const { market, account, update, toast } = useStore();
  const [horizon, setHorizon] = useState<Horizon>(account.defaultHorizon);
  const coin = coins.find((c) => c.symbol === symbol);

  const a = useMemo(() => (coin ? analyze(coin, horizon, market.fearGreed.value) : null), [coin, horizon, market.fearGreed.value]);

  if (!coin || !a) {
    return <Empty icon={<TrendingUp />} title="این کوین در فهرست ۲۰۰ کوین نیست" action={<Link href="/signals"><Button>بازگشت به سیگنال‌ها</Button></Link>} />;
  }

  const s = a.signal;
  const w = normalizeWeights(DEFAULT_WEIGHTS[horizon]);
  const watched = account.watchlist.includes(symbol);
  const candles = a.history.candles.slice(-110);
  const meta = HORIZON_META[horizon];

  return (
    <div className="space-y-4">
      <Link href="/signals" className="inline-flex items-center gap-1 text-xs text-muted hover:text-ink">
        <ArrowRight size={14} /> همه سیگنال‌ها
      </Link>

      {/* سربرگ */}
      <div className="card flex flex-wrap items-center gap-4 p-4 sm:p-5">
        <CoinIcon symbol={coin.symbol} size={52} />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-xl font-extrabold">{coin.name}</h1>
            <span className="num text-sm text-muted">{coin.symbol}/USDT</span>
            <Badge>{CATEGORY_FA[coin.category] ?? coin.category}</Badge>
            <Badge>رتبه {faNum(coin.rank)}</Badge>
            {!coin.live && <Badge tone="warn">قیمت نمونه</Badge>}
          </div>
          <div className="mt-2 flex flex-wrap items-baseline gap-3">
            <span className="num text-2xl font-extrabold">{fmtPrice(coin.price)}$</span>
            <span className={cx("num text-sm font-bold", coin.change24h >= 0 ? "text-long" : "text-short")}>{fmtPct(coin.change24h, 2, true)} ۲۴س</span>
            {coin.marketCap && <span className="text-xs text-muted">ارزش بازار {fmtCompact(coin.marketCap)}$</span>}
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Segmented
            value={horizon}
            onChange={setHorizon}
            options={[
              { value: "SHORT_TERM", label: "کوتاه‌مدت" },
              { value: "LONG_TERM", label: "بلندمدت" },
            ]}
          />
          <Button
            variant="outline"
            size="md"
            aria-pressed={watched}
            onClick={() => {
              update((acc) => ({ ...acc, watchlist: watched ? acc.watchlist.filter((x) => x !== symbol) : [...acc.watchlist, symbol] }));
              toast(watched ? "از دیده‌بان حذف شد" : "به دیده‌بان اضافه شد");
            }}
          >
            <Star size={16} className={watched ? "fill-warn text-warn" : ""} />
            {watched ? "در دیده‌بان" : "دیده‌بان"}
          </Button>
        </div>
      </div>

      <div className="grid gap-4 xl:grid-cols-[1fr_380px]">
        <div className="space-y-4">
          {/* سیگنال */}
          <Card
            title={
              <span className="flex items-center gap-2">
                سیگنال {meta.label} <DirectionBadge d={s.direction} size="lg" />
              </span>
            }
            subtitle={`تایم‌فریم ${meta.tf} • امتیاز ≥ ۶۰ لانگ، ≤ ۴۰ شورت، بین آن خنثی`}
            action={
              <div className="text-left">
                <div className="text-[11px] text-muted">امتیاز ۵لایه</div>
                <div className="num text-2xl font-extrabold">{faNum(s.totalScore, 1)}</div>
              </div>
            }
          >
            {!s.actionable && (
              <Notice tone="muted" className="mb-4">
                امتیاز در محدوده خنثی است؛ Auto-Bot روی این کوین معامله‌ای باز نمی‌کند. سطوح زیر فقط برای اطلاع است.
              </Notice>
            )}
            <div className="grid gap-5 md:grid-cols-[1fr_1fr]">
              <RangeLadder s={s} />
              <div className="space-y-4">
                <WinRatePanel s={s} />
                <div className="grid grid-cols-2 gap-2 text-xs">
                  <div className="rounded-xl border border-line bg-surface-2/60 p-2.5">
                    <div className="text-muted">ریسک تا حد ضرر</div>
                    <div className="num mt-1 font-bold text-short">{fmtPct(-Math.abs((s.range.stopLoss - s.range.current) / s.range.current) * 100, 2)}</div>
                  </div>
                  <div className="rounded-xl border border-line bg-surface-2/60 p-2.5">
                    <div className="text-muted">نسبت R/R تا TP2</div>
                    <div className="num mt-1 font-bold">۱ : {faNum(Math.abs(s.range.tp2 - s.range.current) / Math.abs(s.range.current - s.range.stopLoss), 1)}</div>
                  </div>
                </div>
                {s.actionable && (
                  <Link href={`/copy?autobot=1`} className="block">
                    <Button className="w-full" size="lg">
                      <Bot size={18} /> اجرای خودکار با Auto-Bot
                    </Button>
                  </Link>
                )}
              </div>
            </div>
          </Card>

          {/* نمودار زنده با اندیکاتورها */}
          <LiveIndicatorCard symbol={symbol} />

          {/* نمودار */}
          <Card title="نمودار قیمت و سطوح" subtitle={`${faNum(candles.length)} کندل ${meta.tf} آخر • ناحیه رنگی = رنج ورود`} pad>
            <CandleChart
              candles={candles}
              zone={{ low: s.range.entryLow, high: s.range.entryHigh }}
              levels={[
                { price: s.range.tp3, label: "TP3", tone: "long" },
                { price: s.range.tp2, label: "TP2", tone: "long" },
                { price: s.range.tp1, label: "TP1", tone: "long" },
                { price: s.range.stopLoss, label: "SL", tone: "short" },
              ]}
            />
            {!coin.live && <p className="mt-2 text-[11px] text-muted">تاریخچه کندل تا اتصال پایپ‌لاین TimescaleDB شبیه‌سازی‌شده و به قیمت فعلی ختم می‌شود.</p>}
          </Card>

          {/* پنج لایه */}
          <Card title="تحلیل ۵ لایه" subtitle="هر فاکتور جدا امتیاز ۰ تا ۱۰۰ می‌گیرد و با وزن همین افق ترکیب می‌شود.">
            <div className="grid items-center gap-6 md:grid-cols-[240px_1fr]">
              <div className="mx-auto">
                <Radar values={FACTOR_KEYS.map((k) => s.factors[k])} labels={FACTOR_KEYS.map((k) => FACTOR_META[k].short)} />
              </div>
              <div className="space-y-3.5">
                {FACTOR_KEYS.map((k) => {
                  const v = s.factors[k];
                  return (
                    <div key={k}>
                      <div className="mb-1.5 flex items-center justify-between text-xs">
                        <span className="flex items-center gap-1.5 font-semibold">
                          {FACTOR_META[k].label}
                          <InfoTip text={FACTOR_META[k].hint} />
                        </span>
                        <span className="flex items-center gap-3">
                          <span className="text-muted">وزن {fmtPct(w[k] * 100, 0)}</span>
                          <span className="num w-8 text-left font-bold">{faNum(v, 0)}</span>
                        </span>
                      </div>
                      <ScoreBar value={v} />
                    </div>
                  );
                })}
              </div>
            </div>
            <div className="mt-4 flex flex-wrap gap-2">
              <Link href={`/studio?symbol=${coin.symbol}&h=${horizon}`}>
                <Button variant="secondary" size="sm">
                  <Zap size={14} /> وزن‌ها را خودت تنظیم کن (استودیو)
                </Button>
              </Link>
            </div>
          </Card>
        </div>

        <div className="space-y-4">
          <Calculator s={s} />

          <Card title="پشتوانه و آزادسازی توکن">
            <div className="space-y-4 text-sm">
              <div>
                <div className="mb-2 flex items-center gap-1.5 text-xs text-muted">
                  <Building2 size={14} /> سرمایه‌گذاران و حامیان
                </div>
                {coin.backers.length ? (
                  <div className="flex flex-wrap gap-1.5">
                    {coin.backers.map((b) => (
                      <span key={b} className="chip text-ink">
                        {b}
                      </span>
                    ))}
                  </div>
                ) : (
                  <p className="text-xs text-muted">
                    {coin.category === "Meme" ? "میم‌کوین؛ بدون پشتوانه سرمایه‌گذار خطرپذیر." : "داده سرمایه‌گذار عمومی ثبت نشده است."}
                  </p>
                )}
              </div>
              <div>
                <div className="mb-2 flex items-center gap-1.5 text-xs text-muted">
                  <CalendarClock size={14} /> آزادسازی ۳۰ روز آینده
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[13px]">{coin.nextUnlock}</span>
                  <Badge tone={coin.unlock30dPct >= 1.5 ? "short" : coin.unlock30dPct >= 0.7 ? "warn" : "long"}>
                    {coin.unlock30dPct >= 1.5 ? "فشار عرضه بالا" : coin.unlock30dPct >= 0.7 ? "فشار متوسط" : "فشار کم"}
                  </Badge>
                </div>
              </div>
              <div className="rounded-xl bg-surface-2 p-3 text-[11px] leading-5 text-muted">
                امتیاز فاندامنتال {faNum(coin.fundamental, 0)} از رتبه بازار، تعداد سرمایه‌گذاران ردیف اول و فشار آنلاک ساخته می‌شود. تقویم آنلاک تا اتصال فید RootData برآورد نمونه است.
              </div>
            </div>
          </Card>

          <Card title={<span className="flex items-center gap-2"><Newspaper size={16} /> اخبار و سنتیمنت</span>}>
            <div className="space-y-2 text-xs">
              <div className="flex items-center justify-between">
                <span className="text-muted">امتیاز اخبار (افت زمانی نمایی)</span>
                <span className="num font-bold">{faNum(s.factors.news, 0)}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-muted">شاخص ترس و طمع بازار</span>
                <span className="num font-bold">
                  {faNum(market.fearGreed.value)} — {market.fearGreed.label}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-muted">امتیاز معکوس سنتیمنت</span>
                <span className="num font-bold">{faNum(s.factors.sentiment, 0)}</span>
              </div>
              <p className="pt-1 leading-5 text-muted">
                هر خبر یک بار با مدل زبانی برچسب سنتیمنت و شدت می‌گیرد و فقط ضریب افت زمانی‌اش با گذر زمان کم می‌شود. نیمه‌عمر اثر خبر در افق کوتاه‌مدت حدود ۱۴ ساعت و در بلندمدت حدود ۳ روز است.
              </p>
            </div>
          </Card>

          {coin.volume24h && (
            <Card title="بازار">
              <div className="text-xs">
                <div className="flex justify-between py-1.5">
                  <span className="text-muted">حجم ۲۴ ساعته</span>
                  <span className="num font-semibold">{fmtUsd(coin.volume24h, 0)}</span>
                </div>
                <div className="flex justify-between py-1.5">
                  <span className="text-muted">ATR روزانه</span>
                  <span className="num font-semibold">{fmtPrice(coin.atr)}</span>
                </div>
              </div>
            </Card>
          )}
        </div>
      </div>
    </div>
  );
}
