-- فاز ۲: سقف سرمایه پله‌ای، Kill Switch، سقف ضرر روزانه واقعی، صف سیگنال، Paper Trading، یونیورس
-- (بعد از watchlist.sql اجرا می‌شود)

-- ── ربات: بودجه، حالت اجرا، مبنای ریسک ──────────────────────────────
ALTER TABLE copy_subscriptions
    -- سقف سرمایه فعال ربات، مستقل از موجودی حساب. فقط پله‌های مجاز (۱۰۰۰، ۲۵۰۰، ۵۰۰۰)
    ADD COLUMN IF NOT EXISTS capital_budget_usdt NUMERIC(20,2) NOT NULL DEFAULT 1000
        CHECK (capital_budget_usdt IN (1000, 2500, 5000)),
    -- LIVE: سفارش واقعی؛ PAPER: همان حلقه اجرا روی صرافی شبیه‌ساز (کارمزد ۰٫۱٪ + لغزش ۰٫۰۵٪ هر طرف)
    ADD COLUMN IF NOT EXISTS exec_mode VARCHAR(5) NOT NULL DEFAULT 'PAPER' CHECK (exec_mode IN ('LIVE', 'PAPER')),
    -- مبنای Kill Switch: BOT = بودجه + PnL ربات؛ ACCOUNT = کل موجودی حساب صرافی + PnL باز
    ADD COLUMN IF NOT EXISTS risk_equity_basis VARCHAR(7) NOT NULL DEFAULT 'BOT' CHECK (risk_equity_basis IN ('BOT', 'ACCOUNT')),
    ADD COLUMN IF NOT EXISTS kill_drawdown_pct NUMERIC(5,2) NOT NULL DEFAULT 10.00 CHECK (kill_drawdown_pct > 0 AND kill_drawdown_pct <= 50),
    -- exchange_key_id و market_type از قبل در auth.sql هستند
    ADD COLUMN IF NOT EXISTS paused_reason TEXT,
    ADD COLUMN IF NOT EXISTS paused_at TIMESTAMPTZ;

-- تغییر پله سرمایه فقط دستی و با ثبت؛ هر تغییر قابل ردیابی است
CREATE TABLE IF NOT EXISTS bot_capital_changes (
    id BIGSERIAL PRIMARY KEY,
    subscription_id UUID NOT NULL REFERENCES copy_subscriptions(id) ON DELETE CASCADE,
    old_budget_usdt NUMERIC(20,2) NOT NULL,
    new_budget_usdt NUMERIC(20,2) NOT NULL,
    changed_by UUID REFERENCES users(id),
    note TEXT NOT NULL DEFAULT '',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- وضعیت ریسک هر ربات که runner هر دقیقه به‌روز می‌کند
CREATE TABLE IF NOT EXISTS bot_risk_state (
    subscription_id UUID PRIMARY KEY REFERENCES copy_subscriptions(id) ON DELETE CASCADE,
    hwm_equity_usdt NUMERIC(20,6) NOT NULL,          -- اوج Equity از آخرین ریست (شروع یا ادامه دستی)
    day_utc DATE NOT NULL,
    day_start_equity_usdt NUMERIC(20,6) NOT NULL,    -- Equity در اولین پایش روز UTC
    last_equity_usdt NUMERIC(20,6) NOT NULL,
    last_realized_usdt NUMERIC(20,6) NOT NULL DEFAULT 0,
    last_unrealized_usdt NUMERIC(20,6) NOT NULL DEFAULT 0,
    daily_blocked BOOLEAN NOT NULL DEFAULT FALSE,    -- سقف ضرر روزانه خورده؛ ورود جدید تا پایان روز ممنوع
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- رویدادهای ریسک (Kill، سقف روزانه، ادامه دستی، تغییر پله) برای گزارش و ممیزی
CREATE TABLE IF NOT EXISTS bot_risk_events (
    id BIGSERIAL PRIMARY KEY,
    subscription_id UUID NOT NULL REFERENCES copy_subscriptions(id) ON DELETE CASCADE,
    kind VARCHAR(20) NOT NULL CHECK (kind IN ('KILL_SWITCH', 'DAILY_LIMIT', 'RESUME', 'BUDGET_CHANGE', 'ORDER_REJECTED')),
    equity_usdt NUMERIC(20,6),
    hwm_usdt NUMERIC(20,6),
    detail JSONB NOT NULL DEFAULT '{}'::jsonb,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS bot_risk_events_sub_idx ON bot_risk_events(subscription_id, created_at DESC);

-- صف سیگنال: مدل (یا هر منبع) سیگنال را اینجا می‌نویسد؛ runner برای هر ربات فعال مصرف می‌کند.
-- مدل خودش اندازه پوزیشن تعیین نمی‌کند؛ سهم از بودجه (size_pct) سقف دارد و runner آن را با بودجه آزاد برش می‌دهد.
CREATE TABLE IF NOT EXISTS bot_signals (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    strategy_key VARCHAR(60) NOT NULL,
    symbol VARCHAR(40) NOT NULL,                    -- نماد یکپارچه CCXT، مثل BTC/USDT یا BTC/USDT:USDT
    side VARCHAR(5) NOT NULL CHECK (side IN ('LONG', 'SHORT')),
    signal_price NUMERIC(30,10) NOT NULL CHECK (signal_price > 0),
    stop_loss NUMERIC(30,10) NOT NULL CHECK (stop_loss > 0),
    take_profit NUMERIC(30,10) NOT NULL CHECK (take_profit > 0),
    size_pct NUMERIC(5,2) NOT NULL DEFAULT 20 CHECK (size_pct > 0 AND size_pct <= 100),
    expires_at TIMESTAMPTZ NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS bot_signals_live_idx ON bot_signals(strategy_key, created_at DESC);

ALTER TABLE copy_subscriptions ADD COLUMN IF NOT EXISTS strategy_key VARCHAR(60);

-- هر سیگنال برای هر ربات حداکثر یک بار پردازش می‌شود
CREATE TABLE IF NOT EXISTS bot_signal_runs (
    signal_id UUID NOT NULL REFERENCES bot_signals(id) ON DELETE CASCADE,
    subscription_id UUID NOT NULL REFERENCES copy_subscriptions(id) ON DELETE CASCADE,
    outcome VARCHAR(40) NOT NULL,
    trade_id UUID REFERENCES trades_ledger(id),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    PRIMARY KEY (signal_id, subscription_id)
);

-- دفتر معاملات: SL/TP و حالت اجرا لازم است تا runner و Paper بتوانند پوزیشن ربات را مدیریت کنند
ALTER TABLE trades_ledger
    ADD COLUMN IF NOT EXISTS stop_loss NUMERIC(30,10),
    ADD COLUMN IF NOT EXISTS take_profit NUMERIC(30,10),
    ADD COLUMN IF NOT EXISTS exec_mode VARCHAR(5) NOT NULL DEFAULT 'LIVE' CHECK (exec_mode IN ('LIVE', 'PAPER')),
    ADD COLUMN IF NOT EXISTS fees_usd NUMERIC(20,6) NOT NULL DEFAULT 0;
ALTER TABLE trades_ledger DROP CONSTRAINT IF EXISTS trades_ledger_close_source_check;
ALTER TABLE trades_ledger ADD CONSTRAINT trades_ledger_close_source_check
    CHECK (close_source IN ('BOT', 'MANUAL', 'LIQUIDATION', 'MIXED', 'STOP', 'TAKE_PROFIT', 'KILL_SWITCH'));

-- حساب‌های Paper: وضعیت صرافی شبیه‌ساز (موجودی، دارایی‌ها، سفارش‌های شرطی) برای ادامه بعد از ری‌استارت
CREATE TABLE IF NOT EXISTS paper_accounts (
    subscription_id UUID PRIMARY KEY REFERENCES copy_subscriptions(id) ON DELETE CASCADE,
    state JSONB NOT NULL,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ── یونیورس «۱۰۰ ارز برتر با پشتوانه»: اسنپ‌شات روزانه point-in-time ─────────
CREATE TABLE IF NOT EXISTS universe_snapshots (
    snapshot_date DATE NOT NULL,
    exchange_set VARCHAR(120) NOT NULL,      -- مثلاً "binance,bingx" — یونیورس به صرافی‌های هدف وابسته است
    symbol VARCHAR(20) NOT NULL,
    included BOOLEAN NOT NULL,
    rank INT,                                -- فقط برای included
    score NUMERIC(10,6),
    mcap_usd NUMERIC(24,2),
    mcap_rank INT,
    vol_24h_usd NUMERIC(24,2),               -- میانه ۷ روزه روی صرافی‌های هدف
    spread_pct NUMERIC(10,6),
    depth_1pct_usd NUMERIC(24,2),            -- کمینه دو سمت
    history_days INT,
    reasons_excluded TEXT[] NOT NULL DEFAULT '{}',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    PRIMARY KEY (snapshot_date, exchange_set, symbol)
);
CREATE INDEX IF NOT EXISTS universe_snapshots_rank_idx ON universe_snapshots(snapshot_date, exchange_set, rank) WHERE included;

-- ── حذف CoinEx (تعطیل‌شده؛ برداشت تا ۲۲ دسامبر ۲۰۲۶؛ در CCXT ۴٫۵ وجود ندارد) ─────────────
-- کلیدهای موجود CoinEx غیرفعال و ربات‌هایشان متوقف می‌شوند؛ ردیف‌ها برای سابقه می‌مانند ولی هیچ کلید فعال CoinEx مجاز نیست.
UPDATE copy_subscriptions SET status = 'PAUSED_RISK', paused_reason = 'EXCHANGE_DISCONTINUED: CoinEx', paused_at = NOW()
 WHERE status = 'ACTIVE' AND exchange_key_id IN (SELECT id FROM exchange_api_keys WHERE exchange = 'COINEX');
UPDATE exchange_api_keys SET is_active = FALSE WHERE exchange = 'COINEX';
ALTER TABLE exchange_api_keys DROP CONSTRAINT IF EXISTS exchange_api_keys_exchange_check;
ALTER TABLE exchange_api_keys ADD CONSTRAINT exchange_api_keys_exchange_check
    CHECK (exchange IN ('BINGX', 'TOOBIT', 'LBANK') OR (exchange = 'COINEX' AND NOT is_active));
