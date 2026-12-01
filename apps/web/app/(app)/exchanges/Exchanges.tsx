"use client";

import { useEffect, useState } from "react";
import { Check, CheckCircle2, KeyRound, Loader2, Lock, Plug, ShieldCheck, ShieldX, Trash2, XCircle } from "lucide-react";
import { ERROR_FA, uid, useStore } from "../../../lib/store";
import { EXCHANGES, type ExchangeId } from "../../../lib/masters";
import { cx, faNum, fmtDate, fmtUsd } from "../../../lib/format";
import { Badge, Button, Card, Empty, Modal, Notice, PageHeader, Switch } from "../../../components/ui/primitives";

type Check = { label: string; state: "wait" | "ok" | "fail"; note?: string };

export function Exchanges() {
  const { account, act, mode, toast } = useStore();
  const [open, setOpen] = useState(false);
  const [remove, setRemove] = useState<string | null>(null);

  return (
    <div className="space-y-4">
      <PageHeader
        title="اتصال صرافی"
        subtitle="پول همیشه در حساب صرافی خودتان می‌ماند. پلتفرم فقط با کلید API بدون مجوز برداشت سفارش می‌گذارد."
        actions={
          <Button onClick={() => setOpen(true)}>
            <Plug size={16} /> اتصال صرافی
          </Button>
        }
      />

      <div className="grid gap-3 md:grid-cols-3">
        {[
          { icon: ShieldX, t: "بدون مجوز برداشت", d: "کلیدی که اجازه برداشت داشته باشد رد می‌شود؛ اگر صرافی راه بررسی نداشته باشد هم رد می‌شود." },
          { icon: Lock, t: "رمزنگاری AES-256-GCM", d: "کلید و Secret هرکدام با IV مستقل رمز و به شناسه شما گره زده می‌شوند." },
          { icon: KeyRound, t: "ساب‌اکانت اختصاصی", d: "ربات روی ساب‌اکانت جدا معامله می‌کند تا معامله دستی شما با آن قاطی نشود." },
        ].map(({ icon: Icon, t, d }) => (
          <div key={t} className="card flex gap-3 p-4">
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-long/10 text-long">
              <Icon size={19} />
            </span>
            <div>
              <div className="text-sm font-bold">{t}</div>
              <p className="mt-1 text-xs leading-6 text-muted">{d}</p>
            </div>
          </div>
        ))}
      </div>

      <Card title="حساب‌های متصل" pad={false}>
        {account.exchanges.length === 0 ? (
          <div className="p-5 pt-0">
            <Empty icon={<Plug />} title="هنوز صرافی متصل نیست" body="CoinEx، BingX، Toobit یا LBank را وصل کنید." action={<Button onClick={() => setOpen(true)}>اتصال</Button>} />
          </div>
        ) : (
          <div className="divide-y divide-line/60">
            {account.exchanges.map((e) => {
              const meta = EXCHANGES[e.exchange];
              const bots = account.subs.filter((s) => s.exchangeId === e.id && s.status !== "STOPPED").length;
              return (
                <div key={e.id} className="flex flex-wrap items-center gap-4 px-4 py-4 sm:px-5">
                  <span className="grid h-11 w-11 place-items-center rounded-2xl text-sm font-extrabold text-white" style={{ background: meta.color }}>
                    {meta.name.slice(0, 2)}
                  </span>
                  <div className="min-w-[180px] flex-1">
                    <div className="flex flex-wrap items-center gap-2 font-bold">
                      {meta.name} <span className="text-xs font-normal text-muted">— {e.label}</span>
                    </div>
                    <div className="num mt-1 text-[11px] text-muted">{e.keyMask} • از {fmtDate(e.connectedAt)}</div>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    <Badge tone="long"><Check size={11} /> خواندن + معامله</Badge>
                    {e.verified === false ? (
                      <Badge tone="warn"><Loader2 size={11} className="animate-spin" /> در صف بررسی امنیتی</Badge>
                    ) : (
                      <Badge tone="long"><ShieldX size={11} /> برداشت بسته</Badge>
                    )}
                    {e.isSubAccount ? <Badge tone="long">ساب‌اکانت</Badge> : <Badge tone="short">حساب اصلی</Badge>}
                    {e.ipWhitelist ? <Badge tone="long">IP محدود</Badge> : <Badge tone="warn">بدون محدودیت IP</Badge>}
                  </div>
                  <div className="text-left">
                    <div className="num font-bold">{fmtUsd(e.balanceUsdt, 0)}</div>
                    <div className="text-[11px] text-muted">{faNum(bots)} ربات</div>
                  </div>
                  <button className="rounded-lg p-2 text-muted hover:bg-short/10 hover:text-short" onClick={() => setRemove(e.id)} aria-label="حذف اتصال">
                    <Trash2 size={16} />
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </Card>

      <Notice tone="warn">
        بعضی صرافی‌ها کاربران ایرانی را از روی KYC یا IP ورود محدود می‌کنند. اتصال API از سرور پلتفرم این ریسک را برای حساب شما از بین نمی‌برد؛ قوانین صرافی خودتان را بدانید.
      </Notice>

      <ConnectWizard
        open={open}
        onClose={() => setOpen(false)}
        live={mode === "live"}
        onDone={async (conn, raw) => {
          const r = await act("addExchange", { conn, ...raw, exchange: conn.exchange, label: conn.label, isSubAccount: conn.isSubAccount, ipWhitelisted: conn.ipWhitelist });
          if (!r.ok) {
            toast(ERROR_FA[r.error ?? ""] ?? "ثبت کلید انجام نشد", "err");
            return false;
          }
          toast(mode === "live" ? "کلید رمز و ذخیره شد؛ بعد از تأیید امنیتی فعال می‌شود." : "صرافی متصل شد");
          return true;
        }}
      />

      <Modal
        open={!!remove}
        onClose={() => setRemove(null)}
        title="حذف اتصال"
        footer={
          <>
            <Button variant="ghost" onClick={() => setRemove(null)}>
              انصراف
            </Button>
            <Button
              variant="danger"
              onClick={async () => {
                await act("removeExchange", { id: remove });
                setRemove(null);
                toast("اتصال حذف شد و ربات‌های آن متوقف شدند", "warn");
              }}
            >
              حذف و توقف ربات‌ها
            </Button>
          </>
        }
      >
        <p className="text-sm leading-7 text-muted">
          کلید رمزشده از سرور پاک می‌شود و ربات‌های این حساب متوقف می‌شوند. پوزیشن‌های باز روی صرافی می‌مانند؛ بهتر است کلید را در خود صرافی هم حذف کنید.
        </p>
      </Modal>
    </div>
  );
}

function ConnectWizard({
  open,
  onClose,
  onDone,
  live,
}: {
  open: boolean;
  onClose: () => void;
  onDone: (c: import("../../../lib/store").ExchangeConn, raw: { apiKey: string; secret: string }) => Promise<boolean>;
  live: boolean;
}) {
  const [step, setStep] = useState(0);
  const [ex, setEx] = useState<ExchangeId>("COINEX");
  const [label, setLabel] = useState("ساب‌اکانت کپی");
  const [key, setKey] = useState("");
  const [secret, setSecret] = useState("");
  const [sub, setSub] = useState(true);
  const [ip, setIp] = useState(true);
  const [withdrawTicked, setWithdrawTicked] = useState(false);
  const [checks, setChecks] = useState<Check[]>([]);

  useEffect(() => {
    if (!open) {
      setStep(0);
      setKey("");
      setSecret("");
      setChecks([]);
      setWithdrawTicked(false);
    }
  }, [open]);

  const verify = () => {
    setStep(2);
    if (live) {
      // در حالت زنده بررسی واقعی را execution-engine با probe صرافی انجام می‌دهد، نه مرورگر
      setChecks([{ label: "کلید رمز و ذخیره می‌شود؛ بررسی مجوز برداشت در سرور انجام و نتیجه در همین صفحه نمایش داده می‌شود", state: "ok" }]);
      return;
    }
    const list: Check[] = [
      { label: "اتصال و اعتبار امضا", state: "wait" },
      { label: "مجوز معامله (Spot / Futures)", state: "wait" },
      { label: "مجوز برداشت بسته باشد", state: "wait" },
      { label: "حالت پوزیشن One-way", state: "wait" },
    ];
    setChecks(list);
    list.forEach((_, i) => {
      setTimeout(() => {
        setChecks((c) =>
          c.map((x, j) => {
            if (j !== i) return x;
            if (i === 0 && key.trim().length < 16) return { ...x, state: "fail", note: "کلید کوتاه است؛ کلید کامل را کپی کنید." };
            if (i === 2 && withdrawTicked) return { ...x, state: "fail", note: "این کلید مجوز برداشت دارد. کلید جدید بدون برداشت بسازید." };
            return { ...x, state: "ok" };
          })
        );
      }, 500 + i * 550);
    });
  };

  const allOk = checks.length > 0 && checks.every((c) => c.state === "ok");
  const failed = checks.some((c) => c.state === "fail");
  const meta = EXCHANGES[ex];

  return (
    <Modal open={open} onClose={onClose} size="lg" title="اتصال صرافی">
      <ol className="mb-5 flex items-center gap-2 text-[11px]">
        {["انتخاب صرافی", "ساخت و ثبت کلید", "بررسی امنیتی"].map((t, i) => (
          <li key={t} className="flex flex-1 items-center gap-2">
            <span className={cx("grid h-6 w-6 shrink-0 place-items-center rounded-full font-bold", i <= step ? "bg-brand text-brand-ink" : "bg-surface-2 text-muted")}>
              {i < step ? <Check size={13} /> : faNum(i + 1)}
            </span>
            <span className={cx("hidden sm:inline", i <= step ? "text-ink" : "text-muted")}>{t}</span>
            {i < 2 && <span className="h-px flex-1 bg-line" />}
          </li>
        ))}
      </ol>

      {step === 0 && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-2.5">
            {(Object.keys(EXCHANGES) as ExchangeId[]).map((id) => (
              <button
                key={id}
                onClick={() => setEx(id)}
                className={cx("flex items-center gap-3 rounded-2xl border p-3.5 text-right transition", ex === id ? "border-brand bg-brand/10" : "border-line hover:border-brand/40")}
              >
                <span className="grid h-10 w-10 place-items-center rounded-xl text-xs font-extrabold text-white" style={{ background: EXCHANGES[id].color }}>
                  {EXCHANGES[id].name.slice(0, 2)}
                </span>
                <span>
                  <span className="block text-sm font-bold">{EXCHANGES[id].name}</span>
                  <span className="block text-[11px] text-muted">{EXCHANGES[id].note}</span>
                </span>
              </button>
            ))}
          </div>
          <div className="flex justify-end">
            <Button onClick={() => setStep(1)}>ادامه</Button>
          </div>
        </div>
      )}

      {step === 1 && (
        <div className="space-y-4">
          <div className="rounded-2xl border border-line bg-surface-2/50 p-4 text-xs leading-7">
            <div className="mb-1 font-bold text-ink">در {meta.name} این کارها را انجام دهید:</div>
            <ol className="list-inside list-decimal text-muted">
              <li>یک ساب‌اکانت جدید بسازید و موجودی مورد نظر برای ربات را به آن منتقل کنید.</li>
              <li>داخل همان ساب‌اکانت، از بخش مدیریت API یک کلید جدید بسازید.</li>
              <li>
                فقط <b className="text-ink">خواندن</b> و <b className="text-ink">معامله</b> را فعال کنید؛ <b className="text-short">برداشت را هرگز فعال نکنید</b>.
              </li>
              <li>دسترسی را به IP سرورهای پلتفرم محدود کنید (فهرست IP در نسخه عملیاتی همین‌جا نمایش داده می‌شود).</li>
            </ol>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <label className="label">نام این اتصال</label>
              <input className="input" value={label} onChange={(e) => setLabel(e.target.value)} />
            </div>
            <div>
              <label className="label">API Key</label>
              <input className="input num text-left" dir="ltr" autoComplete="off" spellCheck={false} value={key} onChange={(e) => setKey(e.target.value)} placeholder="Access ID / API Key" />
            </div>
            <div>
              <label className="label">Secret Key</label>
              <input className="input num text-left" dir="ltr" type="password" autoComplete="new-password" value={secret} onChange={(e) => setSecret(e.target.value)} placeholder="••••••••" />
            </div>
          </div>
          <div className="space-y-2">
            <label className="flex items-center justify-between rounded-xl border border-line p-3 text-xs">
              <span>این کلید مال یک ساب‌اکانت اختصاصی است</span>
              <Switch checked={sub} onChange={setSub} label="ساب‌اکانت" />
            </label>
            <label className="flex items-center justify-between rounded-xl border border-line p-3 text-xs">
              <span>دسترسی کلید به IP سرور پلتفرم محدود شده</span>
              <Switch checked={ip} onChange={setIp} label="IP" />
            </label>
            {!live && (
              <label className="flex items-center justify-between rounded-xl border border-dashed border-line p-3 text-xs text-muted">
                <span>شبیه‌سازی: این کلید مجوز برداشت دارد</span>
                <Switch checked={withdrawTicked} onChange={setWithdrawTicked} label="مجوز برداشت" />
              </label>
            )}
          </div>
          <Notice tone="info" icon={<Lock size={14} />}>
            کلید مستقیم با HTTPS به سرور می‌رود، همان‌جا با AES-256-GCM رمز می‌شود و دیگر هیچ‌وقت نمایش داده نمی‌شود.
            {!live && " در حالت نمایشی کلید ذخیره نمی‌شود و فقط چهار نویسه اول و آخرش نگه داشته می‌شود."}
          </Notice>
          <div className="flex justify-between">
            <Button variant="ghost" onClick={() => setStep(0)}>
              بازگشت
            </Button>
            <Button disabled={!key || !secret} onClick={verify}>
              بررسی کلید
            </Button>
          </div>
        </div>
      )}

      {step === 2 && (
        <div className="space-y-4">
          <ul className="space-y-2">
            {checks.map((c) => (
              <li key={c.label} className={cx("rounded-xl border p-3 text-sm", c.state === "fail" ? "border-short/40 bg-short/5" : "border-line")}>
                <div className="flex items-center gap-2.5">
                  {c.state === "wait" ? (
                    <Loader2 size={17} className="animate-spin text-muted" />
                  ) : c.state === "ok" ? (
                    <CheckCircle2 size={17} className="text-long" />
                  ) : (
                    <XCircle size={17} className="text-short" />
                  )}
                  {c.label}
                </div>
                {c.note && <p className="mr-7 mt-1 text-xs text-short">{c.note}</p>}
              </li>
            ))}
          </ul>
          {!sub && allOk && (
            <Notice tone="warn">کلید روی حساب اصلی است. اتصال ذخیره می‌شود ولی کپی‌ترید روی آن فعال نمی‌شود تا ساب‌اکانت وصل کنید.</Notice>
          )}
          <div className="flex justify-between">
            <Button variant="ghost" onClick={() => setStep(1)}>
              ویرایش کلید
            </Button>
            <Button
              disabled={!allOk}
              onClick={async () => {
                const k = key.trim();
                const ok = await onDone({
                  id: uid(),
                  exchange: ex,
                  label: label.trim() || meta.name,
                  keyMask: `${k.slice(0, 4)}••••••••${k.slice(-4)}`,
                  isSubAccount: sub,
                  ipWhitelist: ip,
                  balanceUsdt: Math.round(500 + Math.random() * 2500),
                  connectedAt: Date.now(),
                }, { apiKey: k, secret: secret.trim() });
                if (ok) onClose();
              }}
            >
              {failed ? "رد شد" : allOk ? (
                <>
                  <ShieldCheck size={16} /> ذخیره اتصال
                </>
              ) : (
                "در حال بررسی…"
              )}
            </Button>
          </div>
        </div>
      )}
    </Modal>
  );
}
