"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useMemo, useState } from "react";
import { AlertTriangle, FlaskConical, Play, RotateCcw, Save, Trash2 } from "lucide-react";
import { useCoins } from "../../../lib/hooks";
import { uid, useStore } from "../../../lib/store";
import {
  DEFAULT_WEIGHTS,
  FACTOR_KEYS,
  FACTOR_META,
  normalizeWeights,
  runBacktest,
  type Horizon,
  type Weights,
} from "../../../lib/engine";
import { HORIZON_META, buildHistory, scoreSeries } from "../../../lib/market";
import { cx, faNum, fmtDate, fmtPct, fmtPrice, fmtUsd } from "../../../lib/format";
import { Badge, Button, Card, InfoTip, Modal, Notice, PageHeader, Segmented, Slider, Stat, Switch } from "../../../components/ui/primitives";
import { LineChart } from "../../../components/charts/charts";
import { CoinIcon } from "../../../components/ui/CoinIcon";

const PRESETS: { id: string; label: string; w: Weights | null }[] = [
  { id: "default", label: "پیش‌فرض سیستم", w: null },
  { id: "trend", label: "روندی", w: { fundamental: 5, technical: 55, derivatives: 25, news: 10, sentiment: 5 } },
  { id: "deriv", label: "فیوچرز‌محور", w: { fundamental: 5, technical: 25, derivatives: 50, news: 10, sentiment: 10 } },
  { id: "fund", label: "ارزشی", w: { fundamental: 55, technical: 20, derivatives: 5, news: 10, sentiment: 10 } },
  { id: "contra", label: "خلاف جمع", w: { fundamental: 15, technical: 20, derivatives: 15, news: 10, sentiment: 40 } },
];

const COLORS: Record<string, string> = {
  fundamental: "rgb(var(--info))",
  technical: "rgb(var(--brand))",
  derivatives: "#a78bfa",
  news: "rgb(var(--warn))",
  sentiment: "#f472b6",
};

export function Studio() {
  const params = useSearchParams();
  const router = useRouter();
  const coins = useCoins();
  const { account, update, act, toast } = useStore();
  const [symbol, setSymbol] = useState((params.get("symbol") ?? "BTC").toUpperCase());
  const [horizon, setHorizon] = useState<Horizon>((params.get("h") as Horizon) || "SHORT_TERM");
  const [weights, setWeights] = useState<Weights>(DEFAULT_WEIGHTS[horizon]);
  const [entry, setEntry] = useState(60);
  const [exit, setExit] = useState(45);
  const [allowShort, setAllowShort] = useState(horizon === "SHORT_TERM");
  const [feePct, setFeePct] = useState(0.05);
  const [saveOpen, setSaveOpen] = useState(false);
  const [name, setName] = useState("");

  const coin = coins.find((c) => c.symbol === symbol) ?? coins[0];
  const history = useMemo(() => buildHistory(coin.symbol, coin.price, coin.atr, coin.fundamental, horizon), [coin, horizon]);
  const closes = useMemo(() => history.candles.map((c) => c.c), [history]);
  const sum = FACTOR_KEYS.reduce((s, k) => s + weights[k], 0);
  const norm = sum > 0 ? normalizeWeights(weights) : null;

  const opts = { entryThreshold: entry, exitThreshold: exit, allowShort, feeRate: feePct / 100, shortEntryThreshold: 100 - entry, shortExitThreshold: 100 - exit };
  const report = useMemo(() => (norm ? runBacktest(closes, scoreSeries(history, weights), opts) : null), [closes, history, weights, entry, exit, allowShort, feePct]); // eslint-disable-line react-hooks/exhaustive-deps
  const base = useMemo(
    () => runBacktest(closes, scoreSeries(history, DEFAULT_WEIGHTS[horizon]), { allowShort: horizon === "SHORT_TERM", feeRate: feePct / 100 }),
    [closes, history, horizon, feePct]
  );

  // اعتبارسنجی روی ۲۵ کوین بزرگ: جلوی بیش‌برازش روی یک کوین را می‌گیرد.
  const robust = useMemo(() => {
    if (!norm) return null;
    const sample = coins.slice(0, 25);
    const res = sample.map((c) => {
      const h = buildHistory(c.symbol, c.price, c.atr, c.fundamental, horizon);
      return runBacktest(h.candles.map((x) => x.c), scoreSeries(h, weights), opts);
    });
    const profitable = res.filter((r) => r.totalReturnPct > 0).length;
    const median = [...res.map((r) => r.totalReturnPct)].sort((a, b) => a - b)[Math.floor(res.length / 2)];
    const trades = res.reduce((a, r) => a + r.totalTrades, 0);
    const wins = res.reduce((a, r) => a + r.wins, 0);
    return { n: res.length, profitable, median, winRate: trades ? (wins / trades) * 100 : 0, trades };
  }, [coins, horizon, weights, entry, exit, allowShort, feePct]); // eslint-disable-line react-hooks/exhaustive-deps

  const labels = useMemo(() => history.candles.map((c) => fmtDate(c.t)), [history]);
  const bh = useMemo(() => closes.map((c) => (10000 * c) / closes[0]), [closes]);

  const switchHorizon = (h: Horizon) => {
    setHorizon(h);
    setWeights(DEFAULT_WEIGHTS[h]);
    setAllowShort(h === "SHORT_TERM");
  };

  const save = async (activate: boolean) => {
    if (!report || !norm) return;
    const finalName = name.trim() || `استراتژی ${faNum(account.strategies.length + 1)}`;
    const strategy = {
      id: uid(),
      name: finalName,
      horizon,
      weights,
      entry,
      exit,
      allowShort,
      createdAt: Date.now(),
      returnPct: report.totalReturnPct,
      winRate: report.winRatePct,
      maxDd: report.maxDrawdownPct,
    };
    const r = await act("saveStrategy", { strategy, ...strategy });
    if (!r.ok) {
      toast("ذخیره نشد", "err");
      return;
    }
    const id = (r.data?.id as string) ?? strategy.id;
    if (activate) update((a) => ({ ...a, activeStrategyId: id }));
    setSaveOpen(false);
    setName("");
    toast(activate ? "استراتژی ذخیره شد؛ Auto-Bot را با آن راه بیندازید" : "استراتژی ذخیره شد");
    if (activate) router.push(`/copy?autobot=1&strategy=${id}`);
  };

  const diff = report ? report.totalReturnPct - base.totalReturnPct : 0;
  const lowTrades = report && report.totalTrades < 8;

  return (
    <div className="space-y-4">
      <PageHeader
        eyebrow="Strategy Studio"
        title="استودیوی شخصی‌سازی استراتژی"
        subtitle="وزن هر ۵ فاکتور را عوض کنید؛ بک‌تست همان لحظه روی تاریخچه اجرا می‌شود. سفارش در کندل بعد از سیگنال پر می‌شود (بدون نگاه به آینده) و کارمزد دو طرف کم می‌شود."
        actions={
          <Button onClick={() => setSaveOpen(true)} disabled={!report}>
            <Save size={16} /> ذخیره و فعال‌سازی
          </Button>
        }
      />

      <div className="grid gap-4 xl:grid-cols-[380px_1fr]">
        <div className="space-y-4">
          <Card title="داده آزمون">
            <label className="label">رمزارز</label>
            <div className="flex items-center gap-2">
              <CoinIcon symbol={coin.symbol} size={36} />
              <select className="input" value={coin.symbol} onChange={(e) => setSymbol(e.target.value)}>
                {coins.map((c) => (
                  <option key={c.symbol} value={c.symbol}>
                    {c.symbol} — {c.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="mt-4">
              <label className="label">افق</label>
              <Segmented
                className="w-full [&>button]:flex-1"
                value={horizon}
                onChange={switchHorizon}
                options={[
                  { value: "SHORT_TERM", label: "نوسان‌گیری" },
                  { value: "LONG_TERM", label: "بلندمدت" },
                ]}
              />
              <p className="mt-2 text-[11px] text-muted">
                {faNum(history.candles.length)} کندل {HORIZON_META[horizon].tf} • {HORIZON_META[horizon].span} گذشته
              </p>
            </div>
          </Card>

          <Card
            title="وزن فاکتورها"
            action={
              <button onClick={() => setWeights(DEFAULT_WEIGHTS[horizon])} className="flex items-center gap-1 text-xs text-muted hover:text-ink">
                <RotateCcw size={13} /> بازنشانی
              </button>
            }
          >
            <div className="mb-4 flex flex-wrap gap-1.5">
              {PRESETS.map((p) => (
                <button
                  key={p.id}
                  onClick={() => setWeights(p.w ?? DEFAULT_WEIGHTS[horizon])}
                  className="chip transition hover:border-brand/50 hover:text-ink"
                >
                  {p.label}
                </button>
              ))}
            </div>
            <div className="space-y-4">
              {FACTOR_KEYS.map((k) => (
                <Slider
                  key={k}
                  label={FACTOR_META[k].label}
                  hint={FACTOR_META[k].hint}
                  value={weights[k]}
                  onChange={(v) => setWeights((w) => ({ ...w, [k]: v }))}
                  max={100}
                  accent={COLORS[k]}
                  display={norm ? fmtPct(norm[k] * 100, 0) : "—"}
                />
              ))}
            </div>
            {norm ? (
              <div className="mt-4 flex h-2.5 overflow-hidden rounded-full" dir="ltr">
                {FACTOR_KEYS.map((k) => (
                  <div key={k} style={{ width: `${norm[k] * 100}%`, background: COLORS[k] }} title={FACTOR_META[k].short} />
                ))}
              </div>
            ) : (
              <Notice tone="short" className="mt-4">
                دست‌کم یک فاکتور باید وزن داشته باشد.
              </Notice>
            )}
            <p className="mt-2 text-[11px] text-muted">وزن‌ها خودکار به ۱۰۰٪ نرمال می‌شوند.</p>
          </Card>

          <Card title="قوانین ورود و خروج">
            <div className="space-y-4">
              <Slider label="آستانه ورود لانگ" value={entry} onChange={(v) => setEntry(Math.max(v, exit + 5))} min={50} max={85} display={faNum(entry)} hint="وقتی امتیاز ترکیبی به این عدد برسد، کندل بعد وارد می‌شود." />
              <Slider label="آستانه خروج لانگ" value={exit} onChange={(v) => setExit(Math.min(v, entry - 5))} min={25} max={60} display={faNum(exit)} />
              <div className="flex items-center justify-between rounded-xl border border-line bg-surface-2/60 p-3 text-xs">
                <span className="flex items-center gap-1">
                  شورت هم بگیرد (فیوچرز)
                  <InfoTip text={`ورود شورت زیر ${faNum(100 - entry)} و خروج بالای ${faNum(100 - exit)}، قرینه آستانه‌های لانگ.`} />
                </span>
                <Switch checked={allowShort} onChange={setAllowShort} label="شورت" />
              </div>
              <Slider label="کارمزد هر طرف" value={feePct} onChange={setFeePct} min={0} max={0.2} step={0.01} display={fmtPct(feePct, 2)} />
            </div>
          </Card>
        </div>

        <div className="space-y-4">
          {report && (
            <>
              <div className="grid grid-cols-2 gap-3 md:grid-cols-3 2xl:grid-cols-6">
                <Stat label="بازده کل" value={<span className="num">{fmtPct(report.totalReturnPct, 1, true)}</span>} tone={report.totalReturnPct >= 0 ? "long" : "short"} sub={`نگهداری ساده: ${fmtPct(report.buyHoldReturnPct, 1, true)}`} />
                <Stat label="نرخ برد" value={<span className="num">{fmtPct(report.winRatePct, 0)}</span>} sub={`${faNum(report.wins)} از ${faNum(report.totalTrades)} معامله`} />
                <Stat label="Profit Factor" value={<span className="num">{faNum(report.profitFactor, 2)}</span>} tone={report.profitFactor >= 1.3 ? "long" : report.profitFactor < 1 ? "short" : undefined} hint="جمع سودها تقسیم بر جمع زیان‌ها. بالای ۱٫۳ خوب است." />
                <Stat label="بیشترین افت" value={<span className="num">{fmtPct(-report.maxDrawdownPct, 1)}</span>} tone="short" hint="روی ارزش لحظه‌ای پوزیشن باز حساب می‌شود، نه فقط هنگام بستن." />
                <Stat label="زمان در بازار" value={<span className="num">{fmtPct(report.exposurePct, 0)}</span>} />
                <Stat label="سرمایه نهایی" value={<span className="num">{fmtUsd(report.finalCapital, 0)}</span>} sub="از ۱۰٬۰۰۰$" />
              </div>

              <Card
                title="منحنی سرمایه"
                subtitle="استراتژی شما در برابر استراتژی پیش‌فرض و نگهداری ساده (Buy & Hold)."
                action={
                  <Badge tone={Math.abs(diff) < 0.05 ? "muted" : diff > 0 ? "long" : "warn"}>
                    {Math.abs(diff) < 0.05 ? "برابر با پیش‌فرض" : diff > 0 ? "بهتر از پیش‌فرض" : "ضعیف‌تر از پیش‌فرض"} ({fmtPct(base.totalReturnPct, 1, true)})
                  </Badge>
                }
              >
                <LineChart
                  height={280}
                  labels={labels}
                  baseline={10000}
                  format={(v) => fmtUsd(v, 0)}
                  series={[
                    { name: "استراتژی شما", values: report.equityCurve, color: "rgb(var(--brand))", area: true },
                    { name: "پیش‌فرض", values: base.equityCurve, color: "rgb(var(--info))", dashed: true },
                    { name: "نگهداری", values: bh, color: "rgb(var(--muted))", dashed: true },
                  ]}
                />
                <div className="mt-3 flex flex-wrap gap-4 text-[11px] text-muted">
                  <span className="flex items-center gap-1.5"><span className="h-0.5 w-4 bg-brand" /> استراتژی شما</span>
                  <span className="flex items-center gap-1.5"><span className="h-0.5 w-4 bg-info" /> پیش‌فرض سیستم</span>
                  <span className="flex items-center gap-1.5"><span className="h-0.5 w-4 bg-muted" /> نگهداری</span>
                </div>
              </Card>

              {(lowTrades || (robust && robust.profitable / robust.n < 0.5)) && (
                <Notice tone="warn" icon={<AlertTriangle size={15} />}>
                  {lowTrades && <>فقط {faNum(report.totalTrades)} معامله؛ نتیجه آماری قابل اتکا نیست. </>}
                  {robust && robust.profitable / robust.n < 0.5 && (
                    <>این وزن‌ها روی کمتر از نیمی از ۲۵ کوین بزرگ سودده بوده‌اند؛ احتمالاً فقط به همین کوین «فیت» شده‌اند.</>
                  )}
                </Notice>
              )}

              <div className="grid gap-4 lg:grid-cols-2">
                <Card title="آزمون پایداری" subtitle="همین تنظیمات روی ۲۵ کوین بزرگ؛ استراتژی خوب فقط روی یک کوین جواب نمی‌دهد.">
                  {robust && (
                    <div className="space-y-3">
                      <div className="flex items-end justify-between">
                        <div>
                          <div className="num text-3xl font-extrabold">
                            {faNum(robust.profitable)}
                            <span className="text-base text-muted">/{faNum(robust.n)}</span>
                          </div>
                          <div className="text-xs text-muted">کوین سودده</div>
                        </div>
                        <div className="text-left text-xs">
                          <div>
                            میانه بازده <b className={cx("num", robust.median >= 0 ? "text-long" : "text-short")}>{fmtPct(robust.median, 1, true)}</b>
                          </div>
                          <div className="mt-1">
                            نرخ برد کل <b className="num">{fmtPct(robust.winRate, 0)}</b> ({faNum(robust.trades)} معامله)
                          </div>
                        </div>
                      </div>
                      <div className="h-2 overflow-hidden rounded-full bg-line" dir="ltr">
                        <div className="h-full rounded-full bg-long" style={{ width: `${(robust.profitable / robust.n) * 100}%` }} />
                      </div>
                    </div>
                  )}
                </Card>

                <Card title="آخرین معاملات" pad>
                  <div className="max-h-52 overflow-y-auto text-xs">
                    {report.trades.length === 0 ? (
                      <p className="text-muted">با این آستانه‌ها هیچ معامله‌ای باز نشد.</p>
                    ) : (
                      [...report.trades]
                        .reverse()
                        .slice(0, 30)
                        .map((t, i) => (
                          <div key={i} className="flex items-center justify-between border-b border-line/50 py-1.5 last:border-0">
                            <span className="flex items-center gap-2">
                              <Badge tone={t.side === "LONG" ? "long" : "short"}>{t.side === "LONG" ? "لانگ" : "شورت"}</Badge>
                              <span className="num text-muted">
                                {fmtPrice(t.entryPrice)} ← {fmtPrice(t.exitPrice)}
                              </span>
                            </span>
                            <span className={cx("num font-bold", t.pnl >= 0 ? "text-long" : "text-short")}>{fmtPct(t.pnlPct, 2, true)}</span>
                          </div>
                        ))
                    )}
                  </div>
                </Card>
              </div>
            </>
          )}

          {account.strategies.length > 0 && (
            <Card title="استراتژی‌های ذخیره‌شده" pad={false}>
              <div className="divide-y divide-line/60">
                {account.strategies.map((st) => (
                  <div key={st.id} className="flex flex-wrap items-center gap-3 px-4 py-3 sm:px-5">
                    <FlaskConical size={18} className="text-brand" />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2 text-sm font-bold">
                        {st.name}
                        {account.activeStrategyId === st.id && <Badge tone="brand">فعال</Badge>}
                      </div>
                      <div className="text-[11px] text-muted">
                        {HORIZON_META[st.horizon].label} • بازده بک‌تست {fmtPct(st.returnPct, 1, true)} • برد {fmtPct(st.winRate, 0)} • افت {fmtPct(-st.maxDd, 1)}
                      </div>
                    </div>
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={() => {
                        setHorizon(st.horizon);
                        setWeights(st.weights);
                        setEntry(st.entry);
                        setExit(st.exit);
                        setAllowShort(st.allowShort);
                      }}
                    >
                      <Play size={13} /> بارگذاری
                    </Button>
                    <Link href={`/copy?autobot=1&strategy=${st.id}`}>
                      <Button size="sm">فعال‌سازی</Button>
                    </Link>
                    <button
                      className="rounded-lg p-1.5 text-muted hover:bg-short/10 hover:text-short"
                      aria-label="حذف"
                      onClick={async () => {
                        const r = await act("deleteStrategy", { id: st.id });
                        if (!r.ok) toast(r.error === "strategy_in_use" ? "این استراتژی در یک ربات فعال استفاده می‌شود" : "حذف نشد", "err");
                      }}
                    >
                      <Trash2 size={15} />
                    </button>
                  </div>
                ))}
              </div>
            </Card>
          )}

          <p className="text-[11px] leading-5 text-muted">
            بازده گذشته تضمین بازده آینده نیست. تا اتصال پایپ‌لاین کندل، تاریخچه هر کوین شبیه‌سازی‌شده و به قیمت فعلی ختم می‌شود؛ امتیاز هر کندل فقط از داده همان کندل و قبل از آن ساخته می‌شود.
          </p>
        </div>
      </div>

      <Modal
        open={saveOpen}
        onClose={() => setSaveOpen(false)}
        title="ذخیره استراتژی"
        footer={
          <>
            <Button variant="secondary" onClick={() => save(false)}>
              فقط ذخیره
            </Button>
            <Button onClick={() => save(true)}>ذخیره و فعال‌سازی با Auto-Bot</Button>
          </>
        }
      >
        <label className="label">نام استراتژی</label>
        <input className="input" value={name} onChange={(e) => setName(e.target.value)} placeholder="مثلاً روندی تهاجمی" autoFocus />
        {report && (
          <div className="mt-4 grid grid-cols-3 gap-2 text-center text-xs">
            <div className="rounded-xl bg-surface-2 p-2">
              <div className="text-muted">بازده</div>
              <div className="num font-bold">{fmtPct(report.totalReturnPct, 1, true)}</div>
            </div>
            <div className="rounded-xl bg-surface-2 p-2">
              <div className="text-muted">برد</div>
              <div className="num font-bold">{fmtPct(report.winRatePct, 0)}</div>
            </div>
            <div className="rounded-xl bg-surface-2 p-2">
              <div className="text-muted">افت</div>
              <div className="num font-bold">{fmtPct(-report.maxDrawdownPct, 1)}</div>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
