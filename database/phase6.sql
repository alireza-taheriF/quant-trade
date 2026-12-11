-- فاز ۶: اجرای استراتژی چرخش VT20 (Paper و Live، یک مسیر)
-- (بعد از phase2.sql اجرا می‌شود)
--
-- تقسیم کار:
--   * تصمیم روزانه فقط با همان کد پایتونی که بک‌تست شد (alpha4.rotation.decide_day) گرفته می‌شود و
--     در rotation_decisions/rotation_orders نوشته می‌شود — یک تصمیم برای هر ربات در هر روز UTC.
--   * اجرا، دفتر، Kill Switch، سقف بودجه و تلگرام همان runner مشترک TS است.

-- هر ربات چرخشی: strategy_key = 'VT20' روی copy_subscriptions

-- وضعیت مسیر-وابسته استراتژی (last_reb، prev_on، peak) — فقط کار پایتون می‌نویسد
CREATE TABLE IF NOT EXISTS rotation_state (
    subscription_id UUID PRIMARY KEY REFERENCES copy_subscriptions(id) ON DELETE CASCADE,
    state JSONB NOT NULL,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- تصمیم روزانه: کلید اصلی (ربات، روز) یعنی هیچ‌وقت دو تصمیم (و دو سری سفارش) برای یک روز ساخته نمی‌شود
CREATE TABLE IF NOT EXISTS rotation_decisions (
    subscription_id UUID NOT NULL REFERENCES copy_subscriptions(id) ON DELETE CASCADE,
    day_utc DATE NOT NULL,
    status VARCHAR(12) NOT NULL DEFAULT 'PENDING'
        CHECK (status IN ('PENDING', 'EXECUTING', 'DONE', 'PARTIAL', 'FAILED', 'SKIPPED')),
    regime_raw BOOLEAN,
    regime_on BOOLEAN NOT NULL,
    regime_changed VARCHAR(3) CHECK (regime_changed IN ('ON', 'OFF')),
    rebalance BOOLEAN NOT NULL DEFAULT FALSE,
    scale NUMERIC(10,6),
    ex_ante_vol NUMERIC(10,6),
    exposure NUMERIC(10,6),
    equity_ref_usdt NUMERIC(20,6),
    targets JSONB NOT NULL DEFAULT '{}'::jsonb,
    data_last_day DATE NOT NULL,                     -- آخرین کندل روزانه بسته‌شده که تصمیم دید (باید D−1 باشد)
    strategy_sha256 VARCHAR(64) NOT NULL,            -- هش پیش‌ثبت Paper Trading
    note TEXT,
    summary JSONB,                                   -- نتیجه اجرا (پرشده‌ها، کارمزد، لغزش) که runner می‌نویسد
    notified BOOLEAN NOT NULL DEFAULT FALSE,
    computed_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    executed_at TIMESTAMPTZ,
    PRIMARY KEY (subscription_id, day_utc)
);

CREATE TABLE IF NOT EXISTS rotation_orders (
    id BIGSERIAL PRIMARY KEY,
    subscription_id UUID NOT NULL,
    day_utc DATE NOT NULL,
    seq INT NOT NULL,                                -- ترتیب اجرا: اول فروش‌ها
    symbol VARCHAR(40) NOT NULL,                     -- نماد یکپارچه CCXT، مثل SOL/USDT
    side VARCHAR(4) NOT NULL CHECK (side IN ('BUY', 'SELL')),
    qty NUMERIC(28,10),                              -- فروش: مقدار دارایی (NULL = همه)
    notional_usdt NUMERIC(20,6),                     -- خرید: مبلغ USDT
    ref_price NUMERIC NOT NULL,               -- قیمت مرجع تصمیم (باز شدن روز D)
    reason VARCHAR(12) NOT NULL CHECK (reason IN ('REGIME_OFF', 'TRAIL', 'ROTATE', 'TRIM', 'ENTER', 'ADD')),
    status VARCHAR(10) NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING', 'FILLED', 'FAILED', 'SKIPPED')),
    client_order_id VARCHAR(64) UNIQUE NOT NULL,     -- یکتا: تلاش دوباره هرگز سفارش تکراری نمی‌سازد
    fill_qty NUMERIC(28,10),
    fill_price NUMERIC,
    fee_usdt NUMERIC(20,6),
    error TEXT,
    executed_at TIMESTAMPTZ,
    FOREIGN KEY (subscription_id, day_utc) REFERENCES rotation_decisions(subscription_id, day_utc) ON DELETE CASCADE,
    UNIQUE (subscription_id, day_utc, seq)
);

-- Equity روزانه هر ربات (برای افت حداکثر ۹۰ روزه، گزارش هفتگی و مقایسه با شبیه‌ساز)
CREATE TABLE IF NOT EXISTS bot_equity_daily (
    subscription_id UUID NOT NULL REFERENCES copy_subscriptions(id) ON DELETE CASCADE,
    day_utc DATE NOT NULL,
    first_equity_usdt NUMERIC(20,6) NOT NULL,
    last_equity_usdt NUMERIC(20,6) NOT NULL,
    min_equity_usdt NUMERIC(20,6) NOT NULL,
    max_equity_usdt NUMERIC(20,6) NOT NULL,
    hwm_usdt NUMERIC(20,6) NOT NULL,
    exposure_usdt NUMERIC(20,6) NOT NULL DEFAULT 0,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    PRIMARY KEY (subscription_id, day_utc)
);

-- پیام‌های یک‌باره (شروع، گزارش هفتگی، هشدار نبود تصمیم) — جلوگیری از تکرار
CREATE TABLE IF NOT EXISTS bot_notices (
    subscription_id UUID NOT NULL REFERENCES copy_subscriptions(id) ON DELETE CASCADE,
    key VARCHAR(60) NOT NULL,
    sent_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    PRIMARY KEY (subscription_id, key)
);

-- دقت قیمت: NUMERIC(20,8) برای ارزهای کم‌قیمت (SHIB ~0.0000178، PEPE، BONK) فقط ۳–۴ رقم معنادار نگه می‌داشت
-- و بهای تمام‌شده و PnL را غلط ثبت می‌کرد (در بازپخش، تطبیق حسابداری Paper آن را گرفت). قیمت‌ها بدون سقف دقت.
ALTER TABLE trades_ledger ALTER COLUMN entry_price TYPE NUMERIC, ALTER COLUMN exit_price TYPE NUMERIC,
    ALTER COLUMN stop_loss TYPE NUMERIC, ALTER COLUMN take_profit TYPE NUMERIC;

-- منبع بستن در دفتر: فروش‌های استراتژی چرخش
ALTER TABLE trades_ledger DROP CONSTRAINT IF EXISTS trades_ledger_close_source_check;
ALTER TABLE trades_ledger ADD CONSTRAINT trades_ledger_close_source_check
    CHECK (close_source IN ('BOT', 'MANUAL', 'LIQUIDATION', 'MIXED', 'STOP', 'TAKE_PROFIT', 'KILL_SWITCH',
                            'REGIME_OFF', 'TRAIL', 'ROTATE', 'TRIM'));

ALTER TABLE bot_risk_events DROP CONSTRAINT IF EXISTS bot_risk_events_kind_check;
ALTER TABLE bot_risk_events ADD CONSTRAINT bot_risk_events_kind_check
    CHECK (kind IN ('KILL_SWITCH', 'DAILY_LIMIT', 'RESUME', 'BUDGET_CHANGE', 'ORDER_REJECTED',
                    'ROTATION_ERROR', 'DECISION_MISSING', 'ACCOUNTING_MISMATCH', 'STARTED', 'STOPPED'));
