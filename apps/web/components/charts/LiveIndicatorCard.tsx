"use client";

import { useEffect, useState } from "react";
import type { Candle } from "../../lib/market";
import { Card, Notice, Segmented } from "../ui/primitives";
import { IndicatorChart } from "./IndicatorChart";

type TF = "15m" | "30m" | "1h" | "4h" | "1d";
const TF_FA: Record<TF, string> = { "15m": "۱۵د", "30m": "۳۰د", "1h": "۱س", "4h": "۴س", "1d": "روزانه" };

/** نمودار کندل واقعی از لایه CCXT با اندیکاتورها برای صفحه هر کوین. */
export function LiveIndicatorCard({ symbol }: { symbol: string }) {
  const [tf, setTf] = useState<TF>("1h");
  const [data, setData] = useState<{ candles: Candle[]; source: string } | null | "error">(null);
  useEffect(() => {
    let dead = false;
    setData(null);
    fetch(`/api/candles?symbol=${symbol}&tf=${tf}&limit=500`)
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then((j) => !dead && setData(j))
      .catch(() => !dead && setData("error"));
    return () => {
      dead = true;
    };
  }, [symbol, tf]);
  return (
    <Card
      title="نمودار زنده و اندیکاتورها"
      subtitle={data && data !== "error" ? `منبع: ${data.source} • فقط کندل‌های بسته‌شده` : undefined}
      pad
      action={<Segmented size="sm" value={tf} onChange={setTf} options={(Object.keys(TF_FA) as TF[]).map((k) => ({ value: k, label: TF_FA[k] }))} />}
    >
      {data === "error" ? (
        <Notice tone="warn">کندل زنده این کوین از هیچ‌کدام از صرافی‌های تنظیم‌شده در دسترس نبود.</Notice>
      ) : data ? (
        <IndicatorChart candles={data.candles} />
      ) : (
        <div className="h-[420px] animate-pulse rounded-xl bg-surface-2" />
      )}
    </Card>
  );
}
