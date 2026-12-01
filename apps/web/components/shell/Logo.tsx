import Link from "next/link";

export function Logo({ href = "/", compact = false }: { href?: string; compact?: boolean }) {
  return (
    <Link href={href} className="flex items-center gap-2.5" aria-label="کوانت‌ترید">
      <svg width="32" height="32" viewBox="0 0 32 32" aria-hidden>
        <defs>
          <linearGradient id="lg" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="rgb(var(--brand))" />
            <stop offset="1" stopColor="rgb(var(--info))" />
          </linearGradient>
        </defs>
        <rect width="32" height="32" rx="9" fill="url(#lg)" />
        <path d="M8 21l5-6 4 3 7-9" stroke="#fff" strokeWidth="2.6" fill="none" strokeLinecap="round" strokeLinejoin="round" />
        <circle cx="24" cy="9" r="2.2" fill="#fff" />
      </svg>
      {!compact && (
        <span className="leading-none">
          <span className="block text-[15px] font-extrabold tracking-tight">کوانت‌ترید</span>
          <span className="mt-1 block text-[10px] font-medium text-muted">دستیار کوانت و کپی‌ترید</span>
        </span>
      )}
    </Link>
  );
}
