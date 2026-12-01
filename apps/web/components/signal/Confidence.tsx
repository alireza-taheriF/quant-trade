import type { Signal } from "../../lib/engine";
import type { TrackRecord } from "../../lib/market";
import { faNum, fmtPct } from "../../lib/format";
import { Ring } from "../charts/charts";
import { InfoTip, ScoreBar } from "../ui/primitives";

export function ConfidencePanel({ s, track, compact = false }: { s: Signal; track: TrackRecord; compact?: boolean }) {
  return (
    <div className="flex items-center gap-4">
      <Ring value={s.confidence} size={compact ? 64 : 88} stroke={compact ? 6 : 8}>
        <div>
          <div className="num text-lg font-extrabold leading-none">{faNum(s.confidence, 0)}٪</div>
          {!compact && <div className="mt-1 text-[10px] text-muted">دقت واقعی</div>}
        </div>
      </Ring>
      <div className="min-w-0 flex-1 space-y-2.5 text-xs">
        <div>
          <div className="mb-1 flex items-center justify-between">
            <span className="flex items-center gap-1 text-muted">
              عملکرد تاریخی
              <InfoTip
                text={`استراتژی همین افق روی تاریخچه همین کوین ${faNum(track.trades)} معامله داشته و ${faNum(track.wins)} بار سود داده (${fmtPct(track.rawWinRate)}). برای اینکه نمونه کوچک عدد اغراق‌آمیز نسازد، به سمت میانگین کل (۴۵٪) منقبض شده است.`}
              />
            </span>
            <span className="num font-bold">
              {fmtPct(s.historicalAccuracy, 0)} <span className="font-normal text-muted">({faNum(track.trades)} معامله)</span>
            </span>
          </div>
          <ScoreBar value={s.historicalAccuracy} tone="rgb(var(--info))" />
        </div>
        <div>
          <div className="mb-1 flex items-center justify-between">
            <span className="flex items-center gap-1 text-muted">
              همگرایی لحظه‌ای
              <InfoTip text="هرچه پنج فاکتور به هم نزدیک‌تر باشند (انحراف معیار کمتر)، همگرایی بیشتر است. همگرایی بالا یعنی فاکتورها هم‌نظرند، نه اینکه سود قطعی است." />
            </span>
            <span className="num font-bold">{fmtPct(s.alignment, 0)}</span>
          </div>
          <ScoreBar value={s.alignment} tone="rgb(var(--brand))" />
        </div>
        {!compact && (
          <p className="text-[11px] leading-5 text-muted">
            دقت واقعی = ۵۰٪ عملکرد تاریخی + ۵۰٪ همگرایی. این عدد احتمال سود نیست؛ شاخصی برای مقایسه سیگنال‌هاست.
          </p>
        )}
      </div>
    </div>
  );
}
