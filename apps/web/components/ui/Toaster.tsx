"use client";

import { CheckCircle2, AlertTriangle, XCircle } from "lucide-react";
import { useStore } from "../../lib/store";
import { cx } from "../../lib/format";

export function Toaster() {
  const { toasts } = useStore();
  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-20 z-[90] flex flex-col items-center gap-2 px-4 lg:bottom-6" aria-live="polite">
      {toasts.map((t) => (
        <div
          key={t.id}
          className={cx(
            "pointer-events-auto flex max-w-md items-center gap-2.5 rounded-2xl border bg-surface px-4 py-3 text-sm shadow-pop animate-fade-up",
            t.tone === "ok" ? "border-long/30" : t.tone === "warn" ? "border-warn/30" : "border-short/30"
          )}
        >
          {t.tone === "ok" ? (
            <CheckCircle2 size={18} className="shrink-0 text-long" />
          ) : t.tone === "warn" ? (
            <AlertTriangle size={18} className="shrink-0 text-warn" />
          ) : (
            <XCircle size={18} className="shrink-0 text-short" />
          )}
          <span>{t.msg}</span>
        </div>
      ))}
    </div>
  );
}
