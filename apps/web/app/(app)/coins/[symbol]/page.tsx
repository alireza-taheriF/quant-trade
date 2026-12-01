import { COINS } from "../../../../lib/coins";
import { CoinDetail } from "./CoinDetail";

export function generateStaticParams() {
  return COINS.map((c) => ({ symbol: c.symbol }));
}

export async function generateMetadata({ params }: { params: Promise<{ symbol: string }> }) {
  const { symbol } = await params;
  const c = COINS.find((x) => x.symbol === symbol.toUpperCase());
  return { title: c ? `تحلیل ${c.name} (${c.symbol})` : "کوین" };
}

export default async function Page({ params }: { params: Promise<{ symbol: string }> }) {
  const { symbol } = await params;
  return <CoinDetail symbol={symbol.toUpperCase()} />;
}
