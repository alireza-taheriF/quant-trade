import type { Signal } from "../../lib/engine";
import { WINRATE_WINDOW, winRateTone } from "../../lib/winrate";
import { faNum, fmtDate, fmtPct } from "../../lib/format";
import { Ring } from "../charts/charts";
import { InfoTip, ScoreBar } from "../ui/primitives";

const TONE_COLOR = { long: "rgb(var(--long))", muted: "rgb(var(--muted))", short: "rgb(var(--short))" } as const;

/** نرخ برد واقعی سیگنال‌های مشابه؛ جایگزین «دقت واقعی» قبلی. */
export function WinRatePanel({ s, compact = false }: { s: Signal; compact?: boolean }) {
  const tone = winRateTone(s.winRate);
  return (
    <div className="flex items-center gap-4">
      <Ring value={s.winRate ?? 0} size={compact ? 64 : 88} stroke={compact ? 6 : 8} color={TONE_COLOR[tone]}>
        <div>
          <div className="num text-lg font-extrabold leading-none">{s.winRate === null ? "—" : `${faNum(s.winRate, 0)}٪`}</div>
          {!compact && <div className="mt-1 text-[10px] text-muted">نرخ برد واقعی</div>}
        </div>
      </Ring>
      <div className="min-w-0 flex-1 space-y-2.5 text-xs">
        {s.winRate === null ? (
          <p className="leading-6 text-muted">برای سیگنال خنثی نرخ برد اندازه‌گیری نمی‌شود.</p>
        ) : (
          <>
            <div>
              <div className="mb-1 flex items-center justify-between">
                <span className="flex items-center gap-1 text-muted">
                  سیگنال‌های مشابه
                  <InfoTip text="سیگنال‌های واقعی همین افق، همین جهت و همین بازه قدرت امتیاز در ۱۲ ماه اخیر، روی ۴۰ کوین پرحجم هر ماه. موفق یعنی قیمت قبل از حد ضرر به حد سود ۱ رسیده است." />
                </span>
                <span className="num font-bold">
                  {faNum(s.winRateN)} نمونه
                </span>
              </div>
              <div className="relative" dir="ltr">
                <ScoreBar value={s.winRate} tone={TONE_COLOR[tone]} />
                <span className="absolute top-[-3px] h-3 w-px bg-ink/60" style={{ left: "50%" }} title="شانس ≈ ۵۰٪" />
              </div>
              <div className="mt-1 flex justify-between text-[10px] text-muted">
                <span>خط وسط = حدس تصادفی (۵۰٪)</span>
                <span>
                  {fmtDate(WINRATE_WINDOW[0])} تا {fmtDate(WINRATE_WINDOW[1])}
                </span>
              </div>
            </div>
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-1 text-muted">
                هم‌جهتی فاکتورها
                <InfoTip text="هرچه پنج فاکتور به هم نزدیک‌تر باشند، هم‌جهتی بیشتر است. این عدد احتمال موفقیت نیست و در بک‌تست رابطه‌ای با برد نداشت." />
              </span>
              <span className="num font-bold">{fmtPct(s.alignment, 0)}</span>
            </div>
          </>
        )}
        {!compact && (
          <p className="text-[11px] leading-5 text-muted">
            عدد بالای ۵۰٪ یعنی این نوع سیگنال در گذشته از حدس تصادفی بهتر بوده؛ تضمین سود نیست و کارمزد در آن لحاظ نشده.
          </p>
        )}
      </div>
    </div>
  );
}
