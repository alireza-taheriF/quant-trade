"use client";

import Link from "next/link";
import { useState } from "react";
import { FileText, LogOut, Moon, RotateCcw, Shield, Sun, User } from "lucide-react";
import { TwoFactor } from "./TwoFactor";
import { useStore } from "../../../lib/store";
import { fmtDate } from "../../../lib/format";
import { Badge, Button, Card, Modal, PageHeader, Segmented } from "../../../components/ui/primitives";

export function Settings() {
  const { account, act, reset, theme, setTheme, toast, mode, session, logout } = useStore();
  const [name, setName] = useState(account.name);
  const [confirm, setConfirm] = useState(false);

  return (
    <div className="max-w-3xl space-y-4">
      <PageHeader title="تنظیمات" />
      <Card title={<span className="flex items-center gap-2"><User size={16} /> حساب</span>}>
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="label">نام نمایشی</label>
            <div className="flex gap-2">
              <input className="input" value={name} onChange={(e) => setName(e.target.value)} />
              <Button
                variant="secondary"
                onClick={async () => {
                  const r = await act("settings", { fullName: name });
                  toast(r.ok ? "ذخیره شد" : "ذخیره نشد", r.ok ? "ok" : "err");
                }}
              >
                ذخیره
              </Button>
            </div>
          </div>
          <div>
            <label className="label">پلن</label>
            <div className="flex h-11 items-center gap-2">
              <Badge tone={account.plan === "PRO" ? "brand" : "muted"}>{account.plan === "PRO" ? "Pro" : "رایگان"}</Badge>
              {account.proUntil && <span className="text-xs text-muted">تا {fmtDate(account.proUntil)}</span>}
              <Link href="/wallet" className="text-xs font-semibold text-brand">
                مدیریت
              </Link>
            </div>
          </div>
        </div>
      </Card>

      <Card title="ظاهر و پیش‌فرض‌ها">
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="label">تم</label>
            <Segmented
              value={theme}
              onChange={setTheme}
              options={[
                { value: "dark", label: <span className="flex items-center gap-1.5"><Moon size={13} /> تیره</span> },
                { value: "light", label: <span className="flex items-center gap-1.5"><Sun size={13} /> روشن</span> },
              ]}
            />
          </div>
          <div>
            <label className="label">افق پیش‌فرض سیگنال‌ها</label>
            <Segmented
              value={account.defaultHorizon}
              onChange={(v) => void act("settings", { defaultHorizon: v })}
              options={[
                { value: "SHORT_TERM", label: "نوسان‌گیری" },
                { value: "LONG_TERM", label: "بلندمدت" },
              ]}
            />
          </div>
        </div>
      </Card>

      {mode === "live" && session && <TwoFactor enabled={session.totpEnabled} />}

      <Card title={<span className="flex items-center gap-2"><Shield size={16} /> امنیت</span>}>
        <ul className="space-y-2 text-xs leading-6 text-muted">
          <li>• ورود دومرحله‌ای (TOTP) برای ورود، اتصال صرافی جدید و تغییر قفل‌های ریسک اجباری است.</li>
          <li>• کلیدهای API با AES-256-GCM و IV مستقل برای هر فیلد رمز می‌شوند و به شناسه شما گره خورده‌اند.</li>
          <li>• کلید دارای مجوز برداشت در هیچ شرایطی پذیرفته نمی‌شود.</li>
          <li>• نشست‌ها بعد از ۷ روز بی‌استفادگی منقضی می‌شوند.</li>
        </ul>
      </Card>

      <Card title={<span className="flex items-center gap-2"><FileText size={16} /> سلب مسئولیت</span>}>
        <p className="text-xs leading-7 text-muted">
          کوانت‌ترید ابزار تحلیل و اجرای خودکار است، نه مشاور سرمایه‌گذاری. «نرخ برد واقعی» سهم سیگنال‌های مشابه در ۱۲ ماه اخیر است که قبل از حد ضرر به حد سود ۱ رسیدند؛ کارمزد در آن لحاظ نشده و تضمین آینده نیست. معامله رمزارز، به‌ویژه با اهرم، می‌تواند به از دست رفتن بخش زیادی از سرمایه منجر شود. حساب صرافی و پایبندی به قوانین آن با کاربر است.
        </p>
      </Card>

      {mode === "live" ? (
        <Card title="خروج" subtitle={session?.email}>
          <Button variant="outline" onClick={() => void logout()}>
            <LogOut size={15} /> خروج از حساب
          </Button>
        </Card>
      ) : (
        <Card title="حساب نمایشی" subtitle="همه داده‌های این حساب فقط در مرورگر شما ذخیره شده‌اند.">
          <Button variant="outline" onClick={() => setConfirm(true)}>
            <RotateCcw size={15} /> بازنشانی حساب نمایشی
          </Button>
        </Card>
      )}

      <Modal
        open={confirm}
        onClose={() => setConfirm(false)}
        title="بازنشانی؟"
        footer={
          <>
            <Button variant="ghost" onClick={() => setConfirm(false)}>
              انصراف
            </Button>
            <Button
              variant="danger"
              onClick={() => {
                reset();
                setConfirm(false);
                toast("حساب نمایشی بازنشانی شد");
              }}
            >
              بازنشانی
            </Button>
          </>
        }
      >
        <p className="text-sm text-muted">ربات‌ها، استراتژی‌ها، تراکنش‌ها و تنظیمات به حالت اول برمی‌گردند.</p>
      </Modal>
    </div>
  );
}
