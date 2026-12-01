"use client";

import React, { useMemo, useState } from "react";
import { backtestFromScore, type BacktestReport } from "../lib/backtest";
import { SAMPLE_COINS, type CoinRow, type CoinScores } from "../lib/coins";

type Horizon = "SHORT_TERM" | "LONG_TERM";
type MarketType = "SPOT" | "FUTURES";
type Tab = "OVERVIEW" | "FUNDAMENTALS" | "STUDIO";
type Direction = "LONG" | "SHORT" | "NEUTRAL";

const FACTOR_LABELS: Record<keyof CoinScores, string> = {
  fundamental: "فاندامنتال",
  technical: "تکنیکال",
  derivatives: "مشتقه",
  news: "اخبار",
  sentiment: "سنتیمنت",
};

const DEFAULT_WEIGHTS = {
  SHORT_TERM: { fundamental: 10, technical: 35, derivatives: 30, news: 15, sentiment: 10 },
  LONG_TERM: { fundamental: 40, technical: 25, derivatives: 10, news: 15, sentiment: 10 },
};

export default function DashboardPage() {
  const [horizon, setHorizon] = useState<Horizon>("SHORT_TERM");
  const [search, setSearch] = useState("");
  const [selectedSymbol, setSelectedSymbol] = useState("BTC");
  const [activeTab, setActiveTab] = useState<Tab>("OVERVIEW");
  const [weights, setWeights] = useState(DEFAULT_WEIGHTS.SHORT_TERM);
  const [marginInput, setMarginInput] = useState("1000");
  const [leverage, setLeverage] = useState(5);
  const [marketType, setMarketType] = useState<MarketType>("FUTURES");
  const [panicOpen, setPanicOpen] = useState(false);
  const [panicDone, setPanicDone] = useState(false);
  const [backtest, setBacktest] = useState<BacktestReport | null>(null);

  const handleHorizonSwitch = (next: Horizon) => {
    setHorizon(next);
    setWeights(DEFAULT_WEIGHTS[next]);
    setBacktest(null);
  };

  const evaluateCoin = (coin: CoinRow) => {
    const sumW =
      weights.fundamental +
        weights.technical +
        weights.derivatives +
        weights.news +
        weights.sentiment || 1;
    const totalScore = Number(
      (
        (weights.fundamental * coin.scores.fundamental +
          weights.technical * coin.scores.technical +
          weights.derivatives * coin.scores.derivatives +
          weights.news * coin.scores.news +
          weights.sentiment * coin.scores.sentiment) /
        sumW
      ).toFixed(1)
    );

    const vals = Object.values(coin.scores);
    const mean = vals.reduce((a, b) => a + b, 0) / vals.length;
    const std = Math.sqrt(vals.reduce((a, b) => a + (b - mean) ** 2, 0) / vals.length);
    const alignment = Math.max(0, Math.min(100, 100 * (1 - std / 50)));
    const confidence = Number((0.5 * coin.histAccuracy + 0.5 * alignment).toFixed(1));
    const direction: Direction = totalScore >= 60 ? "LONG" : totalScore <= 40 ? "SHORT" : "NEUTRAL";

    const step = coin.atr * (horizon === "SHORT_TERM" ? 1 : 2.2);
    const longLevels = direction !== "SHORT";
    const entryLow = roundPx(longLevels ? coin.price - 0.3 * step : coin.price - 0.1 * step);
    const entryHigh = roundPx(longLevels ? coin.price + 0.1 * step : coin.price + 0.3 * step);
    const stopLoss = roundPx(longLevels ? coin.price - 1.5 * step : coin.price + 1.5 * step);
    const tp1 = roundPx(longLevels ? coin.price + 1.5 * step : Math.max(1e-8, coin.price - 1.5 * step));
    const tp2 = roundPx(longLevels ? coin.price + 3 * step : Math.max(1e-8, coin.price - 3 * step));
    const tp3 = roundPx(longLevels ? coin.price + 4.5 * step : Math.max(1e-8, coin.price - 4.5 * step));

    return { totalScore, confidence, direction, entryLow, entryHigh, stopLoss, tp1, tp2, tp3 };
  };

  const filteredCoins = useMemo(
    () =>
      SAMPLE_COINS.filter(
        (coin) =>
          coin.symbol.toLowerCase().includes(search.trim().toLowerCase()) ||
          coin.name.includes(search.trim())
      ),
    [search]
  );

  const activeCoin = SAMPLE_COINS.find((coin) => coin.symbol === selectedSymbol) ?? SAMPLE_COINS[0];
  const analysis = evaluateCoin(activeCoin);
  const spark = useMemo(() => buildSparkline(activeCoin.symbol, activeCoin.price), [activeCoin]);

  const margin = Math.max(10, Number(marginInput) || 0);
  const pnlStats = useMemo(() => {
    const effLev = marketType === "SPOT" ? 1 : leverage;
    const posSize = margin * effLev;
    const fee = posSize * 0.001;
    const funding = marketType === "SPOT" ? 0 : posSize * 0.0003;
    const move = (target: number) =>
      analysis.direction === "SHORT"
        ? (activeCoin.price - target) / activeCoin.price
        : (target - activeCoin.price) / activeCoin.price;
    const net = (target: number) => posSize * move(target) - fee - funding;
    const liq =
      marketType === "SPOT" || effLev === 1
        ? null
        : roundPx(
            analysis.direction === "SHORT"
              ? activeCoin.price * (1 + 1 / effLev - 0.005)
              : activeCoin.price * (1 - 1 / effLev + 0.005)
          );

    return {
      netTp1: Math.round(net(analysis.tp1)),
      netTp2: Math.round(net(analysis.tp2)),
      netSl: Math.round(net(analysis.stopLoss)),
      liq,
    };
  }, [activeCoin, analysis, leverage, margin, marketType]);

  const weightSum =
    weights.fundamental + weights.technical + weights.derivatives + weights.news + weights.sentiment;

  const runStudioBacktest = () => {
    setBacktest(backtestFromScore(activeCoin.symbol, analysis.totalScore));
  };

  return (
    <main className="mx-auto max-w-7xl px-4 py-6 md:px-8">
      <header className="mb-4 flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-slate-800/80 bg-[#121826] p-4">
        <div>
          <h1 className="text-xl font-bold text-white">کوانت‌ترید پرو</h1>
          <p className="mt-1 text-xs leading-6 text-slate-400">
            تحلیل ۵لایه ۲۰۰ رمزارز برتر • کپی‌ترید غیرحضانتی (CoinEx / BingX)
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3 py-1.5 text-xs">
            <span className="text-slate-300">کیف پول کارمزد: </span>
            <strong className="text-emerald-400">42.50 USDT</strong>
          </div>
          <div className="flex rounded-xl bg-slate-900 p-1 text-xs">
            <button
              type="button"
              onClick={() => handleHorizonSwitch("SHORT_TERM")}
              className={`rounded-lg px-3 py-1.5 transition ${
                horizon === "SHORT_TERM" ? "bg-indigo-600 text-white" : "text-slate-400"
              }`}
            >
              نوسان‌گیری کوتاه‌مدت
            </button>
            <button
              type="button"
              onClick={() => handleHorizonSwitch("LONG_TERM")}
              className={`rounded-lg px-3 py-1.5 transition ${
                horizon === "LONG_TERM" ? "bg-indigo-600 text-white" : "text-slate-400"
              }`}
            >
              سرمایه‌گذاری بلندمدت
            </button>
          </div>
          <button
            type="button"
            onClick={() => {
              setPanicDone(false);
              setPanicOpen(true);
            }}
            className="rounded-xl bg-rose-600/90 px-3 py-1.5 text-xs font-medium text-white hover:bg-rose-500"
          >
            توقف اضطراری
          </button>
        </div>
      </header>

      <section className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatusCard label="نمونه حساب • موجودی Fuel" value="42.50 USDT" tone="text-emerald-400" />
        <StatusCard label="سود تجمعی اشتراک" value="260 USDT" tone="text-white" />
        <StatusCard label="سقف تاریخی سود (HWM)" value="260 USDT" tone="text-indigo-300" />
        <StatusCard
          label="کارمزد بعدی"
          value="فقط بالای سقف"
          tone="text-amber-300"
          hint="ربات ۱۵٪ • مرجع ۲۰٪ (۱۴ + ۶)"
        />
      </section>

      {panicDone && (
        <p className="mb-4 rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-3 text-xs leading-6 text-rose-100">
          دستور توقف اضطراری ثبت شد. در اتصال واقعی، Panic Close هر پوزیشن باز CoinEx و BingX را با
          سفارش بازار و reduce-only می‌بندد و کپی‌ترید را متوقف می‌کند. این داشبورد هنوز به صرافی وصل نیست.
        </p>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <section className="rounded-2xl border border-slate-800/80 bg-[#121826] p-4 lg:col-span-4">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-200">رمزارزهای برتر</h2>
            <span className="text-xs text-slate-400">
              {filteredCoins.length.toLocaleString("fa-IR")} از ۲۰۰ • داده نمونه
            </span>
          </div>
          <input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="جستجوی نماد یا نام (مثلاً BTC)..."
            aria-label="جستجوی رمزارز"
            className="mb-4 w-full rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-xs text-white outline-none focus:border-indigo-500"
          />

          <div className="max-h-[70vh] space-y-2 overflow-y-auto pe-1">
            {filteredCoins.length === 0 && (
              <p className="rounded-xl border border-dashed border-slate-700 px-3 py-10 text-center text-xs text-slate-400">
                نمادی با این عبارت پیدا نشد. نام فارسی یا نماد انگلیسی را امتحان کنید.
              </p>
            )}
            {filteredCoins.map((coin) => {
              const ev = evaluateCoin(coin);
              const active = coin.symbol === activeCoin.symbol;
              return (
                <button
                  key={coin.symbol}
                  type="button"
                  onClick={() => {
                    setSelectedSymbol(coin.symbol);
                    setBacktest(null);
                  }}
                  className={`flex w-full items-center justify-between gap-3 rounded-xl border p-3 text-right transition ${
                    active
                      ? "border-indigo-500/70 bg-indigo-500/10"
                      : "border-slate-800 bg-slate-900/50 hover:border-slate-700"
                  }`}
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="text-[11px] text-slate-500">#{coin.rank}</span>
                      <span className="font-bold text-white">{coin.symbol}</span>
                      <span className="text-xs text-slate-400">{coin.name}</span>
                    </div>
                    <div className="mt-1 text-xs text-slate-400">
                      دقت واقعی: <span className="text-emerald-400">{ev.confidence}%</span>
                    </div>
                  </div>
                  <div className="text-left">
                    <div className="font-mono text-sm text-white">${formatPx(coin.price)}</div>
                    <div className={`text-[11px] ${coin.change24h >= 0 ? "text-emerald-400" : "text-rose-400"}`}>
                      {coin.change24h >= 0 ? "+" : ""}
                      {coin.change24h}%
                    </div>
                    <span className={`mt-1 inline-block rounded-md px-2 py-0.5 text-[11px] font-medium ${badgeClass(ev.direction)}`}>
                      {directionLabel(ev.direction)} • {ev.totalScore}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        </section>

        <section className="rounded-2xl border border-slate-800/80 bg-[#121826] p-5 lg:col-span-8">
          <div className="mb-5 flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 pb-4">
            <div>
              <h2 className="text-lg font-bold text-white">
                {activeCoin.name} ({activeCoin.symbol}/USDT)
              </h2>
              <p className="mt-1 text-xs text-slate-400">
                رتبه بازار #{activeCoin.rank} • دقت تاریخی ۹۰ روزه {activeCoin.histAccuracy}% •{" "}
                {directionLabel(analysis.direction)}
              </p>
            </div>
            <div className="flex flex-wrap gap-2 text-xs">
              {(
                [
                  ["OVERVIEW", "رنج قیمت و ماشین‌حساب"],
                  ["FUNDAMENTALS", "پشتوانه و ۵ فاکتور"],
                  ["STUDIO", "Strategy Studio"],
                ] as const
              ).map(([tab, label]) => (
                <button
                  key={tab}
                  type="button"
                  onClick={() => setActiveTab(tab)}
                  className={`rounded-xl px-3 py-1.5 transition ${
                    activeTab === tab ? "bg-indigo-600 text-white" : "bg-slate-900 text-slate-400 hover:text-white"
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          {activeTab === "OVERVIEW" && (
            <div className="space-y-5">
              <Sparkline points={spark} />
              <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
                <Metric label="درصد دقت واقعی" value={`${analysis.confidence}%`} valueClass="text-emerald-400" />
                <Metric
                  label="رنج ورود"
                  value={`$${formatPx(analysis.entryLow)} تا $${formatPx(analysis.entryHigh)}`}
                />
                <div className="rounded-xl bg-slate-900/80 p-3">
                  <div className="text-xs text-slate-400">اهداف</div>
                  <div className="mt-1 space-y-0.5 font-mono text-xs font-semibold text-emerald-400">
                    <div>TP1 ${formatPx(analysis.tp1)}</div>
                    <div>TP2 ${formatPx(analysis.tp2)}</div>
                    <div>TP3 ${formatPx(analysis.tp3)}</div>
                  </div>
                </div>
                <Metric label="حد ضرر" value={`$${formatPx(analysis.stopLoss)}`} valueClass="text-rose-400" />
              </div>

              <div className="rounded-xl border border-slate-800 bg-slate-900/50 p-4">
                <h3 className="mb-3 text-sm font-semibold text-slate-200">
                  ماشین‌حساب سود خالص، با کسر کارمزد ۰.۱٪ رفت‌وبرگشت و Funding
                </h3>
                <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
                  <label className="text-xs text-slate-400">
                    سرمایه ورودی (USDT)
                    <input
                      type="number"
                      min={10}
                      inputMode="decimal"
                      value={marginInput}
                      onChange={(event) => setMarginInput(event.target.value)}
                      onBlur={() => {
                        const next = Math.max(10, Number(marginInput) || 10);
                        setMarginInput(String(next));
                      }}
                      className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 font-mono text-sm text-white"
                    />
                  </label>
                  <label className="text-xs text-slate-400">
                    نوع بازار
                    <select
                      value={marketType}
                      onChange={(event) => setMarketType(event.target.value as MarketType)}
                      className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white"
                    >
                      <option value="FUTURES">فیوچرز (با اهرم)</option>
                      <option value="SPOT">اسپات (بدون اهرم)</option>
                    </select>
                  </label>
                  <label className="text-xs text-slate-400">
                    اهرم: {marketType === "SPOT" ? "۱x" : `${leverage}x`}
                    <input
                      type="range"
                      min={1}
                      max={20}
                      disabled={marketType === "SPOT"}
                      value={leverage}
                      onChange={(event) => setLeverage(Number(event.target.value))}
                      className="mt-3 w-full accent-indigo-500 disabled:opacity-40"
                    />
                  </label>
                </div>
                <div className="mt-4 grid grid-cols-2 gap-3 border-t border-slate-800 pt-4 text-xs md:grid-cols-4">
                  <PnlStat label="سود خالص TP1" value={`+$${pnlStats.netTp1}`} tone="text-emerald-400" />
                  <PnlStat label="سود خالص TP2" value={`+$${pnlStats.netTp2}`} tone="text-emerald-400" />
                  <PnlStat label="زیان در حد ضرر" value={`$${pnlStats.netSl}`} tone="text-rose-400" />
                  <PnlStat
                    label="قیمت لیکوئید شدن"
                    value={pnlStats.liq ? `$${formatPx(pnlStats.liq)}` : "بدون لیکوئید"}
                    tone="text-amber-400"
                  />
                </div>
              </div>
            </div>
          )}

          {activeTab === "FUNDAMENTALS" && (
            <div className="space-y-4">
              <div className="rounded-xl bg-slate-900/70 p-4">
                <h3 className="mb-2 text-sm font-semibold text-white">سرمایه‌گذاران و پشتوانه</h3>
                <div className="flex flex-wrap gap-2">
                  {activeCoin.backers.map((backer) => (
                    <span
                      key={backer}
                      className="rounded-lg border border-indigo-500/30 bg-indigo-500/10 px-3 py-1 text-xs text-indigo-300"
                    >
                      {backer}
                    </span>
                  ))}
                </div>
                <p className="mt-3 text-xs leading-6 text-slate-400">وضعیت آزادسازی توکن: {activeCoin.nextUnlock}</p>
              </div>
              <div className="rounded-xl bg-slate-900/70 p-4">
                <h3 className="mb-3 text-sm font-semibold text-white">تفکیک امتیاز ۵ فاکتور</h3>
                {(Object.keys(FACTOR_LABELS) as Array<keyof CoinScores>).map((key) => (
                  <div key={key} className="mb-2.5">
                    <div className="mb-1 flex justify-between text-xs text-slate-300">
                      <span>{FACTOR_LABELS[key]}</span>
                      <span className="font-mono">{activeCoin.scores[key]}/100</span>
                    </div>
                    <div className="h-2 w-full rounded-full bg-slate-800">
                      <div className="h-2 rounded-full bg-indigo-500" style={{ width: `${activeCoin.scores[key]}%` }} />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {activeTab === "STUDIO" && (
            <div className="space-y-4">
              <p className="text-xs leading-6 text-slate-400">
                وزن هر فاکتور را عوض کنید. امتیاز هر ۲۰۰ کوین همان لحظه دوباره حساب می‌شود. جمع فعلی وزن‌ها{" "}
                {weightSum} است و پیش از امتیازدهی نرمال می‌شود.
              </p>
              {(Object.keys(weights) as Array<keyof typeof weights>).map((key) => (
                <div key={key} className="rounded-xl bg-slate-900/60 p-3">
                  <div className="mb-1 flex justify-between text-xs">
                    <span className="text-slate-200">{FACTOR_LABELS[key]}</span>
                    <span className="font-mono text-indigo-400">{weights[key]}%</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    aria-label={FACTOR_LABELS[key]}
                    value={weights[key]}
                    onChange={(event) => {
                      setWeights({ ...weights, [key]: Number(event.target.value) });
                      setBacktest(null);
                    }}
                    className="w-full accent-indigo-500"
                  />
                </div>
              ))}
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-800 bg-slate-900/40 p-4">
                <div>
                  <p className="text-sm text-white">بک‌تست آنی روی {activeCoin.symbol}</p>
                  <p className="mt-1 text-xs text-slate-400">
                    سری ۳۶ کندل نمونه با امتیاز فعلی {analysis.totalScore}. ورود از ۶۰ و خروج از ۴۵.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={runStudioBacktest}
                  className="rounded-xl bg-indigo-600 px-4 py-2 text-xs font-medium text-white hover:bg-indigo-500"
                >
                  اجرای بک‌تست
                </button>
              </div>
              {backtest && (
                <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
                  <Metric label="بازده کل" value={`${backtest.totalReturnPct}%`} valueClass="text-emerald-400" />
                  <Metric label="نرخ برد" value={`${backtest.winRatePct}%`} />
                  <Metric label="تعداد معامله" value={String(backtest.totalTrades)} />
                  <Metric label="بیشترین افت" value={`${backtest.maxDrawdownPct}%`} valueClass="text-rose-400" />
                </div>
              )}
            </div>
          )}
        </section>
      </div>

      {panicOpen && (
        <div className="fixed inset-0 z-20 flex items-end justify-center bg-black/60 p-4 sm:items-center">
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="panic-title"
            className="w-full max-w-md rounded-2xl border border-slate-700 bg-[#121826] p-5 shadow-2xl"
          >
            <h3 id="panic-title" className="text-base font-bold text-white">توقف اضطراری</h3>
            <p className="mt-2 text-xs leading-6 text-slate-300">
              همه پوزیشن‌های باز با قیمت بازار و پرچم reduce-only بسته می‌شوند و اشتراک کپی‌ترید متوقف می‌گردد.
              کلید API اگر مجوز برداشت داشته باشد از قبل رد شده است.
            </p>
            <div className="mt-5 flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => {
                  setPanicOpen(false);
                  setPanicDone(true);
                }}
                className="rounded-xl bg-rose-600 px-3 py-2 text-xs font-medium text-white hover:bg-rose-500"
              >
                بله، همه پوزیشن‌ها بسته شوند
              </button>
              <button
                type="button"
                onClick={() => setPanicOpen(false)}
                className="rounded-xl bg-slate-800 px-3 py-2 text-xs text-slate-200 hover:bg-slate-700"
              >
                انصراف
              </button>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}

function StatusCard({
  label,
  value,
  tone,
  hint,
}: {
  label: string;
  value: string;
  tone: string;
  hint?: string;
}) {
  return (
    <div className="rounded-2xl border border-slate-800/80 bg-[#121826] px-4 py-3">
      <div className="text-[11px] text-slate-400">{label}</div>
      <div className={`mt-1 font-mono text-sm font-semibold ${tone}`}>{value}</div>
      {hint && <div className="mt-1 text-[11px] text-slate-500">{hint}</div>}
    </div>
  );
}

function Metric({ label, value, valueClass = "text-white" }: { label: string; value: string; valueClass?: string }) {
  return (
    <div className="rounded-xl bg-slate-900/80 p-3">
      <div className="text-xs text-slate-400">{label}</div>
      <div className={`mt-1 font-mono text-sm font-semibold ${valueClass}`}>{value}</div>
    </div>
  );
}

function PnlStat({ label, value, tone }: { label: string; value: string; tone: string }) {
  return (
    <div>
      <span className="text-slate-400">{label}</span>
      <div className={`mt-1 font-mono text-base font-bold ${tone}`}>{value}</div>
    </div>
  );
}

function Sparkline({ points }: { points: number[] }) {
  const min = Math.min(...points);
  const max = Math.max(...points);
  const span = max - min || 1;
  const coords = points
    .map((point, index) => {
      const x = (index / (points.length - 1)) * 100;
      const y = 28 - ((point - min) / span) * 24;
      return `${x},${y}`;
    })
    .join(" ");

  return (
    <div className="rounded-xl border border-slate-800 bg-slate-900/50 p-3">
      <div className="mb-2 flex items-center justify-between text-xs text-slate-400">
        <span>نمودار نمونه قیمت</span>
        <span>داده زنده صرافی نیست</span>
      </div>
      <svg viewBox="0 0 100 32" className="h-16 w-full" role="img" aria-label="نمودار نمونه قیمت">
        <polyline fill="none" stroke="#818cf8" strokeWidth="1.4" points={coords} />
      </svg>
    </div>
  );
}

function badgeClass(direction: Direction): string {
  if (direction === "LONG") return "bg-emerald-500/15 text-emerald-400";
  if (direction === "SHORT") return "bg-rose-500/15 text-rose-400";
  return "bg-slate-700 text-slate-300";
}

function directionLabel(direction: Direction): string {
  if (direction === "LONG") return "لانگ";
  if (direction === "SHORT") return "شورت";
  return "خنثی";
}

function roundPx(n: number): number {
  const abs = Math.abs(n);
  const digits = abs >= 1000 ? 2 : abs >= 1 ? 4 : abs >= 0.01 ? 6 : 8;
  const factor = 10 ** digits;
  return Math.round(n * factor) / factor;
}

function formatPx(n: number): string {
  const abs = Math.abs(n);
  const digits = abs >= 1000 ? 2 : abs >= 1 ? 2 : abs >= 0.01 ? 4 : 6;
  return n.toLocaleString("en-US", { maximumFractionDigits: digits });
}

function buildSparkline(symbol: string, price: number): number[] {
  const points: number[] = [];
  let cursor = price * 0.9;
  for (let i = 0; i < 32; i += 1) {
    const wobble = Math.sin((i + symbol.charCodeAt(0)) / 3) * 0.015;
    cursor *= 1 + wobble;
    points.push(cursor);
  }
  points[points.length - 1] = price;
  return points;
}
