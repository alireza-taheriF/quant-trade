"use client";

import { useState } from "react";
import { ShieldAlert, Siren } from "lucide-react";
import { Button, Modal, Notice, Switch } from "../ui/primitives";
import { useStore } from "../../lib/store";
import { usePriceMap } from "../../lib/hooks";
import { faNum } from "../../lib/format";

/**
 * Panic Close: همه پوزیشن‌های ربات با سفارش market و reduceOnly بسته می‌شوند،
 * سفارش‌های SL/TP باقی‌مانده لغو می‌شوند (cancelAllOrders) و اشتراک‌ها متوقف می‌شوند.
 * در محصول، این درخواست به صف اولویت‌بالای panic در execution-engine می‌رود.
 */
export function PanicDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { account, closePosition, act, mode, log, toast } = useStore();
  const prices = usePriceMap();
  const [pauseBots, setPauseBots] = useState(true);
  const [confirm, setConfirm] = useState("");
  const n = account.positions.length;
  const ready = confirm.trim() === "بستن";

  const run = async () => {
    if (mode === "live") {
      const r = await act("panic", { pauseBots });
      if (r.ok) {
        toast(r.data?.panicId
          ? "دستور توقف اضطراری ثبت شد؛ نتیجه هر نماد در رویدادها می‌آید."
          : "ربات‌ها متوقف شدند. ارسال سفارش به صرافی غیرفعال است.", "ok");
      } else {
        toast(r.error === "live_trading_disabled" ? "ارسال سفارش به صرافی غیرفعال است." : "ثبت نشد؛ دوباره تلاش کنید.", "err");
      }
      setConfirm("");
      onClose();
      return;
    }
    account.positions.forEach((p) => closePosition(p.id, prices[p.symbol] ?? p.entry, "Panic Close"));
    await act("panic", { pauseBots });
    log({
      tone: "short",
      title: "توقف اضطراری اجرا شد",
      body: `${faNum(n)} پوزیشن با سفارش بازار و reduceOnly بسته شد${pauseBots ? " و همه ربات‌ها متوقف شدند" : ""}.`,
    });
    toast(n ? `${faNum(n)} پوزیشن بسته شد` : "پوزیشن بازی وجود نداشت", n ? "ok" : "warn");
    setConfirm("");
    onClose();
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={
        <span className="flex items-center gap-2 text-short">
          <Siren size={18} /> توقف اضطراری
        </span>
      }
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            انصراف
          </Button>
          <Button variant="danger" disabled={!ready} onClick={run}>
            بستن همه پوزیشن‌ها
          </Button>
        </>
      }
    >
      <p className="text-sm leading-7 text-muted">
        وقتی ارسال سفارش به صرافی فعال باشد، همه <b className="text-ink">{faNum(n)}</b> پوزیشن باز ربات‌ها روی همه صرافی‌های متصل، با سفارش بازار و
        <span className="num mx-1 rounded bg-surface-2 px-1">reduceOnly</span>
        بسته می‌شوند و سفارش‌های حد سود و ضرر باقی‌مانده لغو می‌شوند.
      </p>
      <div className="mt-4 flex items-center justify-between rounded-xl border border-line bg-surface-2 p-3 text-sm">
        <span>ربات‌ها هم متوقف شوند (ورود جدید انجام نشود)</span>
        <Switch checked={pauseBots} onChange={setPauseBots} label="توقف ربات‌ها" />
      </div>
      <Notice tone="warn" icon={<ShieldAlert size={15} />} className="mt-4">
        در بازار پرنوسان قیمت اجرای سفارش بازار ممکن است با قیمت فعلی فرق کند. پوزیشن‌هایی که دستی باز کرده‌اید دست نمی‌خورند.
      </Notice>
      <label className="label mt-4">برای تأیید، کلمه «بستن» را تایپ کنید</label>
      <input className="input" value={confirm} onChange={(e) => setConfirm(e.target.value)} placeholder="بستن" />
    </Modal>
  );
}
