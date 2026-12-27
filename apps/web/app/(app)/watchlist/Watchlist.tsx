"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Bell, BellOff, Plus, Star, Trash2 } from "lucide-react";
import { useStore } from "../../../lib/store";
import { useCoins } from "../../../lib/hooks";
import { cx, faNum, fmtPct, fmtPrice, fmtRelative } from "../../../lib/format";
import { states as calcStates, STATE_FA, type IndicatorStates } from "../../../lib/indicators";
import type { Candle } from "../../../lib/market";
import { Badge, Button, Card, Empty, Modal, NumberField, PageHeader, Segmented } from "../../../components/ui/primitives";
import { CoinIcon } from "../../../components/ui/CoinIcon";
import { IndicatorChart } from "../../../components/charts/IndicatorChart";

type TF = "15m" | "30m" | "1h" | "4h";
const TF_FA: Record<TF, string> = { "15m": "۱۵ دقیقه", "30m": "۳۰ دقیقه", "1h": "۱ ساعت", "4h": "۴ ساعت" };

const ALERT_KINDS = {
  PRICE_ABOVE: "قیمت بالاتر از",
  PRICE_BELOW: "قیمت پایین‌تر از",
  RSI_ABOVE: "RSI بالاتر از",
  RSI_BELOW: "RSI پایین‌تر از",
  BB_BREAK: "شکست باند بولینگر",
  ICHIMOKU_CROSS: "ورود/خروج از ابر ایچیموکو",
  MACD_CROSS: "کراس MACD",
  SMA_CROSS: "کراس SMA ۵۰/۲۰۰",
  NEWS_SHOCK: "خبر مهم (شوک خبری)",
  SIGNAL: "پیش‌بینی آزمایشی ۴ ساعته (BTC، ETH، SOL)",
} as const;
type AlertKind = keyof typeof ALERT_KINDS;

interface ServerAlert { id: string; symbol: string; kind: AlertKind; timeframe: TF; params: Record<string, number>; active: boolean; lastFiredAt: number | null }
interface ServerEvent { id: string; symbol: string; message: string; price: number; at: number }
interface Row { symbol: string; candles: Candle[] | null; source: string; st: IndicatorStates | null }

const tone = (s: string | null | undefined) =>
  s === "bullish" || s === "above_cloud" || s === "up" || s === "oversold" ? "long" :
  s === "bearish" || s === "below_cloud" || s === "down" || s === "overbought" ? "short" : "muted";

function StateBadge({ s }: { s: string | null | undefined }) {
  if (!s) return <span className="text-muted">—</span>;
  return <Badge tone={tone(s) as "long" | "short" | "muted"}>{STATE_FA[s] ?? s}</Badge>;
}

export function Watchlist() {
  const { account, update, mode } = useStore();
  const coins = useCoins();
  const [tf, setTf] = useState<TF>("1h");
  const [rows, setRows] = useState<Record<string, Row>>({});
  const [open, setOpen] = useState<string | null>(null);
  const [add, setAdd] = useState("");
  const [alerts, setAlerts] = useState<ServerAlert[]>([]);
  const [events, setEvents] = useState<ServerEvent[]>([]);
  const [alertFor, setAlertFor] = useState<string | null>(null);
  type Forecast = { asof: string; "4": { up: number; low: number; median: number; high: number } };
  const [predictions, setPredictions] = useState<Record<string, Forecast>>({});
  const list = account.watchlist;
  const bySym = useMemo(() => Object.fromEntries(coins.map((c) => [c.symbol, c])), [coins]);

  const loadServer = useCallback(async () => {
    if (mode !== "live") return;
    const r = await fetch("/api/watchlist", { cache: "no-store" });
    if (!r.ok) { setPredictions({}); return; }
    const j = (await r.json()) as { alerts: ServerAlert[]; events: ServerEvent[] };
    const snapshots = (j as { snapshots?: {symbol:string; timeframe:string; states:{forecast?:Forecast}}[] }).snapshots ?? [];
    const current: Record<string, Forecast> = {};
    for (const snap of snapshots) {
      const f = snap.states.forecast;
      if (f && snap.timeframe === "1h" && Date.now() >= Date.parse(f.asof) && Date.now()-Date.parse(f.asof)<3600000) current[snap.symbol] = f;
    }
    setPredictions(current);
    setAlerts(j.alerts);
    setEvents(j.events);
  }, [mode]);

  useEffect(() => {
    loadServer();
    const t = setInterval(loadServer, 60_000);
    return () => clearInterval(t);
  }, [loadServer]);

  // کندل واقعی هر کوین و وضعیت اندیکاتورها؛ هر ۶۰ ثانیه تازه می‌شود
  useEffect(() => {
    let dead = false;
    const run = async () => {
      const out: Record<string, Row> = {};
      await Promise.all(
        list.map(async (s) => {
          try {
            const r = await fetch(`/api/candles?symbol=${s}&tf=${tf}&limit=400`);
            if (!r.ok) throw new Error();
            const j = (await r.json()) as { source: string; candles: Candle[] };
            out[s] = { symbol: s, candles: j.candles, source: j.source, st: calcStates(j.candles) };
          } catch {
            out[s] = { symbol: s, candles: null, source: "none", st: null };
          }
        }),
      );
      if (!dead) setRows(out);
    };
    run();
    const t = setInterval(run, 60_000);
    return () => {
      dead = true;
      clearInterval(t);
    };
  }, [list, tf]);

  const post = async (body: Record<string, unknown>) => {
    const r = await fetch("/api/watchlist", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
    if (r.ok) {
      const j = (await r.json()) as { alerts: ServerAlert[]; events: ServerEvent[] };
      setAlerts(j.alerts);
      setEvents(j.events);
    }
    return r.ok;
  };

  const addSymbol = () => {
    const s = add.trim().toUpperCase();
    if (!s || list.includes(s)) return;
    update((acc) => ({ ...acc, watchlist: [...acc.watchlist, s] }));
    setAdd("");
  };
  const remove = (s: string) => update((acc) => ({ ...acc, watchlist: acc.watchlist.filter((x) => x !== s) }));

  return (
    <div>
      <PageHeader
        title="واچ‌لیست"
        subtitle="کوین‌هایی که مداوم زیر نظرند: قیمت زنده، وضعیت اندیکاتورها و هشدار تلگرام"
        actions={<Segmented value={tf} onChange={setTf} options={(Object.keys(TF_FA) as TF[]).map((k) => ({ value: k, label: TF_FA[k] }))} />}
      />

      <Card pad className="mb-4">
        <div className="flex flex-wrap items-center gap-2">
          <input
            value={add}
            onChange={(e) => setAdd(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && addSymbol()}
            placeholder="نماد، مثلاً BTC"
            className="w-48 rounded-xl border border-line bg-surface-2 px-3 py-2 text-sm"
            list="wl-coins"
            dir="ltr"
          />
          <datalist id="wl-coins">{coins.slice(0, 200).map((c) => <option key={c.symbol} value={c.symbol} />)}</datalist>
          <Button onClick={addSymbol}><Plus size={16} /> افزودن</Button>
          {mode !== "live" && <span className="text-xs text-muted">حالت نمایشی: واچ‌لیست فقط در همین مرورگر ذخیره می‌شود و هشدار تلگرام فعال نیست.</span>}
        </div>
      </Card>

      {list.length === 0 ? (
        <Empty icon={<Star />} title="واچ‌لیست خالی است" body="از بالا نماد اضافه کنید یا در صفحه هر کوین روی ستاره بزنید." />
      ) : (
        <Card pad={false} className="overflow-x-auto">
          <table className="w-full min-w-[900px] text-sm">
            <thead className="text-xs text-muted">
              <tr className="border-b border-line">
                <th className="p-3 text-start">کوین</th>
                <th className="p-3 text-start">قیمت</th>
                <th className="p-3 text-start">۲۴ ساعت</th>
                <th className="p-3 text-start">RSI</th>
                <th className="p-3 text-start">MACD</th>
                <th className="p-3 text-start">بولینگر</th>
                <th className="p-3 text-start">ایچیموکو</th>
                <th className="p-3 text-start">روند SMA</th>
                <th className="p-3 text-start">رشد ۴ ساعته · میانه و بازه ۸۰٪ (آزمایشی)</th>
                <th className="p-3 text-start">هشدار</th>
                <th className="p-3" />
              </tr>
            </thead>
            <tbody>
              {list.map((s) => {
                const f = mode === "live" && predictions[s] && Date.now()-Date.parse(predictions[s].asof)<3600000 ? predictions[s]["4"] : undefined;
                const r = rows[s];
                const coin = bySym[s];
                const cs = r?.candles;
                const last = cs?.[cs.length - 1]?.c ?? coin?.price;
                // تغییر ۲۴ ساعته از همان کندل‌های واقعی؛ اگر کندل نبود از اسنپ‌شات بازار
                const barsPerDay = { "15m": 96, "30m": 48, "1h": 24, "4h": 6 }[tf];
                const ref = cs && cs.length > barsPerDay ? cs[cs.length - 1 - barsPerDay].c : null;
                const ch24 = ref && last ? ((last / ref) - 1) * 100 : coin?.change24h;
                const nAlerts = alerts.filter((a) => a.symbol === s && a.active).length;
                return (
                  <tr key={s} className={cx("border-b border-line/60 hover:bg-surface-2/60", open === s && "bg-surface-2/60")}>
                    <td className="p-3">
                      <button className="flex items-center gap-2" onClick={() => setOpen(open === s ? null : s)}>
                        <CoinIcon symbol={s} size={26} />
                        <span className="font-semibold">{s}</span>
                        {r?.source === "none" && <Badge tone="warn">بدون داده</Badge>}
                      </button>
                    </td>
                    <td className="num p-3">{last ? fmtPrice(last) : "—"}</td>
                    <td className={cx("num p-3", (ch24 ?? 0) >= 0 ? "text-long" : "text-short")}>{ch24 != null ? fmtPct(ch24, 1, true) : "—"}</td>
                    <td className="p-3"><span className="num me-1">{r?.st?.rsi != null ? faNum(r.st.rsi, 0) : "—"}</span><StateBadge s={r?.st?.rsiState} /></td>
                    <td className="p-3"><StateBadge s={r?.st?.macd} /></td>
                    <td className="p-3"><StateBadge s={r?.st?.bollinger} /></td>
                    <td className="p-3"><StateBadge s={r?.st?.ichimoku} /></td>
                    <td className="p-3"><StateBadge s={r?.st?.smaTrend} /></td>
                    <td className="num p-3" dir="ltr">{f ? <>{fmtPct(f.up*100,1,false)} · {fmtPrice(f.median)}<br/>{fmtPrice(f.low)} – {fmtPrice(f.high)}</> : "—"}</td>
                    <td className="p-3">
                      <button className="flex items-center gap-1 text-muted hover:text-ink disabled:opacity-40" disabled={mode !== "live"} onClick={() => setAlertFor(s)}>
                        <Bell size={15} /> {nAlerts ? faNum(nAlerts) : ""}
                      </button>
                    </td>
                    <td className="p-3">
                      <div className="flex gap-2">
                        <Link href={`/coins/${s}`} className="text-xs text-brand">جزئیات</Link>
                        <button onClick={() => remove(s)} className="text-muted hover:text-short" aria-label="حذف"><Trash2 size={15} /></button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </Card>
      )}

      {open && rows[open]?.candles && (
        <Card title={`${open} — نمودار ${TF_FA[tf]}`} subtitle={`منبع: ${rows[open].source}`} pad className="mt-4">
          <IndicatorChart candles={rows[open].candles as Candle[]} />
        </Card>
      )}

      {mode === "live" && (
        <div className="mt-4 grid gap-4 lg:grid-cols-2">
          <Card title="هشدارهای فعال" pad>
            {alerts.length === 0 ? (
              <p className="text-sm text-muted">هنوز هشداری نساخته‌اید. روی زنگوله کنار هر کوین بزنید.</p>
            ) : (
              <ul className="space-y-2 text-sm">
                {alerts.map((a) => (
                  <li key={a.id} className="flex items-center justify-between gap-2">
                    <span>
                      <b>{a.symbol}</b> · {ALERT_KINDS[a.kind]} {a.params.price ? fmtPrice(a.params.price) : a.params.value ? faNum(a.params.value) : ""} · {TF_FA[a.timeframe] ?? a.timeframe}
                    </span>
                    <span className="flex gap-2">
                      <button onClick={() => post({ action: "toggleAlert", id: a.id })} aria-label="روشن/خاموش">{a.active ? <Bell size={15} /> : <BellOff size={15} className="text-muted" />}</button>
                      <button onClick={() => post({ action: "deleteAlert", id: a.id })} aria-label="حذف"><Trash2 size={15} className="text-muted hover:text-short" /></button>
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </Card>
          <Card title="هشدارهای اخیر" pad>
            {events.length === 0 ? (
              <p className="text-sm text-muted">هنوز هشداری فعال نشده.</p>
            ) : (
              <ul className="space-y-2 text-sm">
                {events.map((e) => (
                  <li key={e.id} className="flex justify-between gap-2">
                    <span>{e.message}</span>
                    <span className="shrink-0 text-xs text-muted">{fmtRelative(e.at)}</span>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>
      )}

      <AlertModal symbol={alertFor} price={alertFor ? rows[alertFor]?.candles?.at(-1)?.c : undefined} onClose={() => setAlertFor(null)} onSave={post} />
    </div>
  );
}

function AlertModal({ symbol, price, onClose, onSave }: { symbol: string | null; price?: number; onClose: () => void; onSave: (b: Record<string, unknown>) => Promise<boolean> }) {
  const [kind, setKind] = useState<AlertKind>("PRICE_ABOVE");
  const [value, setValue] = useState("0");
  const [tf, setTf] = useState<TF>("1h");
  useEffect(() => {
    if (kind.startsWith("PRICE")) setValue(price ? String(Number(price.toPrecision(5))) : "");
    else if (kind === "RSI_ABOVE") setValue("70");
    else if (kind === "RSI_BELOW") setValue("30");
  }, [kind, price]);
  if (!symbol) return null;
  const needsValue = kind.startsWith("PRICE") || kind.startsWith("RSI");
  return (
    <Modal open onClose={onClose} title={`هشدار جدید برای ${symbol}`}>
      <div className="space-y-3">
        <select value={kind} onChange={(e) => setKind(e.target.value as AlertKind)} className="w-full rounded-xl border border-line bg-surface-2 px-3 py-2 text-sm">
          {(Object.keys(ALERT_KINDS) as AlertKind[]).map((k) => <option key={k} value={k}>{ALERT_KINDS[k]}</option>)}
        </select>
        {needsValue && <NumberField label={kind.startsWith("PRICE") ? "قیمت (USDT)" : "مقدار RSI"} value={value} onChange={setValue} />}
        {!kind.startsWith("PRICE") && kind !== "NEWS_SHOCK" && kind !== "SIGNAL" && (
          <Segmented value={tf} onChange={setTf} options={(Object.keys(TF_FA) as TF[]).map((k) => ({ value: k, label: TF_FA[k] }))} />
        )}
        <p className="text-xs text-muted">هشدار فقط وقتی شرط «تازه» برقرار شود فرستاده می‌شود (عبور، نه تکرار)، و با فاصله حداقل ۶۰ دقیقه برای همان قانون.</p>
        <Button
          className="w-full"
          onClick={async () => {
            const params = kind.startsWith("PRICE") ? { price: Number(value) } : kind.startsWith("RSI") ? { value: Number(value) } : {};
            if (await onSave({ action: "addAlert", symbol, kind, timeframe: kind === "SIGNAL" ? "1h" : tf, params })) onClose();
          }}
        >
          ذخیره هشدار
        </Button>
      </div>
    </Modal>
  );
}
