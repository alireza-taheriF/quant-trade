import { hashSeed } from "../../lib/market";
import { cx } from "../../lib/format";

/** آیکون سبک و بدون وابستگی به CDN: حروف نماد روی رنگ ثابت همان نماد. */
export function CoinIcon({ symbol, size = 32, className }: { symbol: string; size?: number; className?: string }) {
  const hue = hashSeed(symbol) % 360;
  const letters = symbol.replace(/^1000/, "").slice(0, symbol.length > 4 ? 2 : 3);
  return (
    <span
      className={cx("grid shrink-0 place-items-center rounded-full font-bold tracking-tight text-white", className)}
      style={{
        width: size,
        height: size,
        fontSize: size * (letters.length > 2 ? 0.3 : 0.36),
        background: `linear-gradient(135deg, hsl(${hue} 70% 52%), hsl(${(hue + 40) % 360} 65% 38%))`,
      }}
      aria-hidden
    >
      {letters}
    </span>
  );
}
