"use client";

import { useMemo } from "react";
import { useStore } from "./store";
import { analyze, coinViews, type Analysis, type CoinView } from "./universe";
import type { Horizon } from "./engine";

export function useCoins(): CoinView[] {
  const { market } = useStore();
  return useMemo(() => coinViews(market), [market]);
}

export function useAnalyses(horizon: Horizon): Analysis[] {
  const coins = useCoins();
  const { market } = useStore();
  const fg = market.fearGreed.value;
  return useMemo(() => coins.map((c) => analyze(c, horizon, fg)), [coins, horizon, fg]);
}

export function usePriceMap(): Record<string, number> {
  const coins = useCoins();
  return useMemo(() => Object.fromEntries(coins.map((c) => [c.symbol, c.price])), [coins]);
}
