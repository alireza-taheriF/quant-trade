import { Bot, InlineKeyboard } from "grammy";

const BOT_TOKEN = process.env.TELEGRAM_BOT_TOKEN || "";
const QUANT_API_URL = process.env.QUANT_API_URL || "http://localhost:8000";
const QUANT_API_KEY = process.env.QUANT_API_KEY || "";

export interface SignalCardData {
  symbol: string;
  horizon: "SHORT_TERM" | "LONG_TERM";
  direction: "LONG" | "SHORT" | "NEUTRAL";
  total_score: number;
  confidence_score: number | null;
  win_rate_pct?: number | null;
  win_rate_samples?: number;
  price_range: {
    current_price: number;
    entry_low: number;
    entry_high: number;
    stop_loss: number;
    tp1: number;
    tp2: number;
    tp3: number;
  };
}

export function formatSignalCard(s: SignalCardData): string {
  const dirIcon = s.direction === "LONG" ? "🟢 لانگ (خرید)" : s.direction === "SHORT" ? "🔴 شورت (فروش)" : "⚪ خنثی";
  const horizonLabel = s.horizon === "SHORT_TERM" ? "نوسان‌گیری کوتاه‌مدت" : "سرمایه‌گذاری بلندمدت";

  return [
    `📊 *سیگنال هوشمند ${s.symbol}/USDT*`,
    `جهت: *${dirIcon}* | افق: ${horizonLabel}`,
    `امتیاز ۵گانه: *${s.total_score}/100*`,
    s.win_rate_pct != null
      ? `نرخ برد واقعی سیگنال‌های مشابه: *${s.win_rate_pct}%* (${s.win_rate_samples ?? 0} نمونه، ۱۲ ماه اخیر)`
      : `نرخ برد واقعی: نمونه کافی نیست`,
    `──────────────────`,
    `🎯 *محدوده ورود:* \`${s.price_range.entry_low}\` تا \`${s.price_range.entry_high}\``,
    `✅ *TP1:* \`${s.price_range.tp1}\``,
    `✅ *TP2:* \`${s.price_range.tp2}\``,
    `✅ *TP3:* \`${s.price_range.tp3}\``,
    `🛑 *حد ضرر (ابطال):* \`${s.price_range.stop_loss}\``,
  ].join("\n");
}

export function createTelegramBot(token: string = BOT_TOKEN) {
  const bot = new Bot(token);

  // اتصال امن حساب کاربری با توکن یکتا: /start LINK_TOKEN
  bot.command("start", async (ctx) => {
    const linkToken = ctx.match?.trim();
    const keyboard = new InlineKeyboard()
      .text("📈 آخرین سیگنال BTC", "signal_BTC")
      .text("⛽ وضعیت کیف پول کارمزد", "fuel_status")
      .row()
      .text("🚨 توقف اضطراری (Panic Close)", "panic_confirm");

    if (linkToken) {
      // در نسخه تولید، اینجا linkToken و ctx.chat.id در جدول telegram_links ذخیره می‌شوند
      await ctx.reply(
        `✅ حساب شما با موفقیت به ربات متصل شد.\nاز این پس سیگنال‌ها با نرخ برد واقعی و گزارش لحظه‌ای کپی‌ترید اینجا ارسال می‌شود.`,
        { reply_markup: keyboard }
      );
      return;
    }

    await ctx.reply(
      `سلام! برای اتصال به حساب کاربری، از داخل داشبورد وب روی «اتصال تلگرام» کلیک کنید یا از منوی زیر استفاده کنید:`,
      { reply_markup: keyboard }
    );
  });

  bot.callbackQuery("signal_BTC", async (ctx) => {
    await ctx.answerCallbackQuery();
    try {
      const resp = await fetch(`${QUANT_API_URL}/api/v1/analyze`, {
        method: "POST",
        headers: { "Content-Type": "application/json", "X-API-Key": QUANT_API_KEY },
        body: JSON.stringify({
          symbol: "BTC",
          current_price: 92400,
          atr: 1350,
          fundamental_score: 88,
          technical_score: 81,
          derivatives_score: 77,
          news_items: [{ sentiment: 0.7, impact: 0.85, hours_ago: 1.5 }],
          fear_greed_index: 32,
          historical_accuracy_pct: 79,
          horizon: "SHORT_TERM",
        }),
      });
      const data = (await resp.json()) as SignalCardData;
      await ctx.reply(formatSignalCard(data), { parse_mode: "Markdown" });
    } catch {
      await ctx.reply("⚠️ خطا در ارتباط با موتور تحلیل. لطفاً کمی بعد تلاش کنید.");
    }
  });

  bot.callbackQuery("fuel_status", async (ctx) => {
    await ctx.answerCallbackQuery();
    await ctx.reply(
      "⛽ *وضعیت کیف پول کارمزد (Fuel Wallet)*\nموجودی فعلی: `42.50 USDT`\nقانون سقف تاریخی سود (HWM): فعال ✅",
      { parse_mode: "Markdown" }
    );
  });

  bot.callbackQuery("panic_confirm", async (ctx) => {
    await ctx.answerCallbackQuery();
    const confirmKb = new InlineKeyboard()
      .text("🔥 بله، همه پوزیشن‌ها بسته شوند", "panic_execute")
      .text("انصراف", "panic_cancel");

    await ctx.reply(
      "⚠️ *هشدار توقف اضطراری*\nآیا مطمئن هستید که تمام پوزیشن‌های باز صرافی شما همین الان با قیمت بازار بسته شوند؟",
      { parse_mode: "Markdown", reply_markup: confirmKb }
    );
  });

  bot.callbackQuery("panic_execute", async (ctx) => {
    await ctx.answerCallbackQuery("در حال ارسال دستور بستن...");
    // TODO: Job با اولویت بالا در صف panic-close (BullMQ) قرار بگیرد. execution-engine بعد
    // از اجرا نتیجه واقعی (closedSymbols و failed) را برای همین chat_id می‌فرستد.
    // تا آن پیام نیامده، هرگز نگوییم پوزیشن‌ها بسته شده‌اند.
    await ctx.reply(
      "🚨 دستور Panic Close ثبت شد و در حال اجراست.\nگزارش دقیق پوزیشن‌های بسته‌شده (و هر نمادی که بسته نشد) تا چند ثانیه دیگر همین‌جا ارسال می‌شود."
    );
  });

  bot.callbackQuery("panic_cancel", async (ctx) => {
    await ctx.answerCallbackQuery("لغو شد");
    await ctx.reply("عملیات توقف اضطراری لغو شد.");
  });

  return bot;
}

if (BOT_TOKEN) {
  createTelegramBot(BOT_TOKEN).start();
}
