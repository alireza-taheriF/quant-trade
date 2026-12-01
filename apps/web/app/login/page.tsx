"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { KeyRound, Loader2, LogIn, UserPlus } from "lucide-react";
import { Logo } from "../../components/shell/Logo";
import { Button, Notice, Segmented } from "../../components/ui/primitives";

const MSG: Record<string, string> = {
  bad_credentials: "ایمیل یا رمز عبور درست نیست.",
  locked: "به‌خاطر تلاش‌های ناموفق، حساب ۱۵ دقیقه قفل است.",
  invalid_email: "ایمیل معتبر نیست.",
  weak_password: "رمز عبور باید دست‌کم ۱۰ نویسه باشد.",
  email_taken: "با این ایمیل قبلاً حساب ساخته شده است.",
  bad_code: "کد درست نیست.",
  demo_mode: "سرور در حالت نمایشی است (DATABASE_URL تنظیم نشده). مستقیم وارد داشبورد شوید.",
};

async function post(url: string, body: object) {
  const r = await fetch(url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
  return { ok: r.ok, data: (await r.json().catch(() => ({}))) as Record<string, unknown> };
}

export default function LoginPage() {
  const [tab, setTab] = useState<"login" | "register">("login");
  const [step, setStep] = useState<"password" | "totp">("password");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [fullName, setFullName] = useState("");
  const [code, setCode] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [demo, setDemo] = useState(false);

  useEffect(() => {
    fetch("/api/auth/session")
      .then((r) => r.json())
      .then((j) => {
        if (j.mode === "demo") setDemo(true);
        else if (j.user && !j.mfaPending) window.location.href = "/dashboard";
        else if (j.mfaPending) setStep("totp");
      })
      .catch(() => setDemo(true));
  }, []);

  const go = () => (window.location.href = "/dashboard");

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setBusy(true);
    try {
      if (step === "totp") {
        const r = await post("/api/auth/totp", { action: "verify", code });
        if (r.ok) return go();
        setError(MSG[String(r.data.error)] ?? "ورود انجام نشد.");
        if (r.data.error === "locked") setStep("password");
        return;
      }
      if (tab === "register") {
        const r = await post("/api/auth/register", { email, password, fullName });
        if (r.ok) return go();
        setError(MSG[String(r.data.error)] ?? "ثبت‌نام انجام نشد.");
        return;
      }
      const r = await post("/api/auth/login", { email, password });
      if (!r.ok) {
        setError(MSG[String(r.data.error)] ?? "ورود انجام نشد.");
        return;
      }
      if (r.data.mfa) setStep("totp");
      else go();
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="grid min-h-screen place-items-center px-4 py-10">
      <div className="w-full max-w-sm">
        <div className="mb-8 flex justify-center">
          <Logo />
        </div>
        <form onSubmit={submit} className="card space-y-4 p-6">
          {demo && (
            <Notice tone="warn">
              {MSG.demo_mode}{" "}
              <Link href="/dashboard" className="font-bold underline">
                ورود به داشبورد نمایشی
              </Link>
            </Notice>
          )}
          {step === "password" ? (
            <>
              <Segmented
                className="w-full [&>button]:flex-1"
                value={tab}
                onChange={(v) => {
                  setTab(v);
                  setError("");
                }}
                options={[
                  { value: "login", label: "ورود" },
                  { value: "register", label: "ثبت‌نام" },
                ]}
              />
              {tab === "register" && (
                <div>
                  <label className="label" htmlFor="name">
                    نام
                  </label>
                  <input id="name" className="input" value={fullName} onChange={(e) => setFullName(e.target.value)} autoComplete="name" />
                </div>
              )}
              <div>
                <label className="label" htmlFor="email">
                  ایمیل
                </label>
                <input id="email" className="input text-left" dir="ltr" type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} />
              </div>
              <div>
                <label className="label" htmlFor="pw">
                  رمز عبور {tab === "register" && <span className="text-muted">(دست‌کم ۱۰ نویسه)</span>}
                </label>
                <input
                  id="pw"
                  className="input text-left"
                  dir="ltr"
                  type="password"
                  required
                  minLength={tab === "register" ? 10 : 1}
                  autoComplete={tab === "register" ? "new-password" : "current-password"}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                />
              </div>
            </>
          ) : (
            <div className="space-y-3 text-center">
              <span className="mx-auto grid h-12 w-12 place-items-center rounded-2xl bg-brand/10 text-brand">
                <KeyRound size={22} />
              </span>
              <p className="text-sm text-muted">کد ۶ رقمی اپ احراز هویت را وارد کنید.</p>
              <input
                className="input num text-center text-lg tracking-[0.5em]"
                dir="ltr"
                inputMode="numeric"
                autoComplete="one-time-code"
                maxLength={6}
                autoFocus
                value={code}
                onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))}
              />
            </div>
          )}
          {error && <Notice tone="short">{error}</Notice>}
          <Button className="w-full" size="lg" disabled={busy || demo || (step === "totp" && code.length !== 6)}>
            {busy ? <Loader2 size={18} className="animate-spin" /> : step === "totp" ? <KeyRound size={18} /> : tab === "login" ? <LogIn size={18} /> : <UserPlus size={18} />}
            {step === "totp" ? "تأیید" : tab === "login" ? "ورود" : "ساخت حساب"}
          </Button>
        </form>
        <p className="mt-6 text-center text-[11px] leading-6 text-muted">
          با ورود، می‌پذیرید که کوانت‌ترید مشاور سرمایه‌گذاری نیست و معامله رمزارز پرریسک است.
        </p>
      </div>
    </div>
  );
}
