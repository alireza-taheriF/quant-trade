"use client";

import { useState } from "react";
import { KeyRound, ShieldCheck } from "lucide-react";
import { Badge, Button, Card, Notice } from "../../../components/ui/primitives";
import { useStore } from "../../../lib/store";

const post = (body: object) =>
  fetch("/api/auth/totp", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) }).then(async (r) => ({
    ok: r.ok,
    status: r.status,
    data: (await r.json().catch(() => ({}))) as Record<string, string>,
  }));

export function TwoFactor({ enabled }: { enabled: boolean }) {
  const { toast } = useStore();
  const [on, setOn] = useState(enabled);
  const [setup, setSetup] = useState<{ secret: string; qrSvg: string } | null>(null);
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);

  const start = async () => {
    setBusy(true);
    const r = await post({ action: "setup" });
    setBusy(false);
    if (r.ok) setSetup({ secret: r.data.secret, qrSvg: r.data.qrSvg });
    else toast("ساخت کلید انجام نشد", "err");
  };
  const confirm = async (action: "enable" | "disable") => {
    setBusy(true);
    const r = await post({ action, code });
    setBusy(false);
    setCode("");
    if (!r.ok) {
      toast(r.status === 429 ? "تلاش زیاد؛ ۱۵ دقیقه دیگر امتحان کنید" : "کد درست نیست", "err");
      return;
    }
    setOn(action === "enable");
    setSetup(null);
    toast(action === "enable" ? "ورود دومرحله‌ای فعال شد" : "ورود دومرحله‌ای خاموش شد", action === "enable" ? "ok" : "warn");
  };

  return (
    <Card
      title={
        <span className="flex items-center gap-2">
          <KeyRound size={16} /> ورود دومرحله‌ای (TOTP)
        </span>
      }
      action={on ? <Badge tone="long"><ShieldCheck size={12} /> فعال</Badge> : <Badge tone="warn">خاموش</Badge>}
    >
      {!on && !setup && (
        <div className="space-y-3">
          <p className="text-sm leading-7 text-muted">
            با Google Authenticator، Microsoft Authenticator یا هر اپ TOTP دیگر. بعد از فعال‌سازی، ورود و کارهای حساس به کد ۶ رقمی نیاز دارند.
          </p>
          <Button onClick={start} disabled={busy}>
            فعال‌سازی
          </Button>
        </div>
      )}
      {setup && (
        <div className="grid gap-4 sm:grid-cols-[200px_1fr] sm:items-center">
          <div className="rounded-2xl bg-white p-2" dangerouslySetInnerHTML={{ __html: setup.qrSvg }} />
          <div className="space-y-3">
            <p className="text-sm text-muted">QR را با اپ احراز هویت اسکن کنید یا این کلید را دستی وارد کنید:</p>
            <div className="num select-all break-all rounded-xl bg-surface-2 px-3 py-2 text-xs">{setup.secret}</div>
            <input
              className="input num text-center tracking-[0.4em]"
              dir="ltr"
              inputMode="numeric"
              maxLength={6}
              placeholder="123456"
              value={code}
              onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))}
            />
            <Button disabled={code.length !== 6 || busy} onClick={() => confirm("enable")}>
              تأیید و فعال‌سازی
            </Button>
            <Notice tone="info">بعد از فعال‌سازی، همه نشست‌های دیگر شما خارج می‌شوند.</Notice>
          </div>
        </div>
      )}
      {on && (
        <div className="flex flex-wrap items-end gap-2">
          <div className="w-40">
            <label className="label">کد فعلی برای خاموش کردن</label>
            <input
              className="input num text-center"
              dir="ltr"
              inputMode="numeric"
              maxLength={6}
              value={code}
              onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))}
            />
          </div>
          <Button variant="outline" disabled={code.length !== 6 || busy} onClick={() => confirm("disable")}>
            خاموش کردن
          </Button>
        </div>
      )}
    </Card>
  );
}
