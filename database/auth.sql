-- احراز هویت وب: نشست‌های سمت سرور و ورود دومرحله‌ای TOTP
-- (بعد از schema.sql اجرا می‌شود)

ALTER TABLE users
    ADD COLUMN IF NOT EXISTS totp_secret_encrypted TEXT,
    ADD COLUMN IF NOT EXISTS totp_iv_hex CHAR(24),
    ADD COLUMN IF NOT EXISTS totp_auth_tag_hex CHAR(32),
    ADD COLUMN IF NOT EXISTS totp_enabled BOOLEAN NOT NULL DEFAULT FALSE,
    -- آخرین گام زمانی TOTP مصرف‌شده؛ جلوی استفاده دوباره از همان کد را می‌گیرد
    ADD COLUMN IF NOT EXISTS totp_last_step BIGINT NOT NULL DEFAULT 0,
    ADD COLUMN IF NOT EXISTS failed_logins INT NOT NULL DEFAULT 0,
    -- شمارنده جدا برای کد TOTP؛ با ورود موفق رمز صفر نمی‌شود تا حدس کد بی‌نهایت نشود
    ADD COLUMN IF NOT EXISTS totp_failures INT NOT NULL DEFAULT 0,
    ADD COLUMN IF NOT EXISTS locked_until TIMESTAMPTZ,
    ADD COLUMN IF NOT EXISTS default_horizon VARCHAR(20) NOT NULL DEFAULT 'SHORT_TERM',
    ADD COLUMN IF NOT EXISTS pro_until TIMESTAMPTZ;

-- توکن نشست فقط به‌صورت هش SHA-256 ذخیره می‌شود؛ نشت دیتابیس نشست فعال نمی‌دهد.
CREATE TABLE IF NOT EXISTS sessions (
    token_hash CHAR(64) PRIMARY KEY,
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    -- نشستی که رمز درست داده ولی هنوز کد TOTP نداده، فقط اجازه تأیید TOTP دارد
    mfa_pending BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    last_seen_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    expires_at TIMESTAMPTZ NOT NULL,
    user_agent TEXT,
    ip INET
);
CREATE INDEX IF NOT EXISTS sessions_user_idx ON sessions(user_id);

-- برچسب و موجودی آخرین همگام‌سازی کلید صرافی برای نمایش در وب
ALTER TABLE exchange_api_keys
    ADD COLUMN IF NOT EXISTS label VARCHAR(60) NOT NULL DEFAULT '',
    ADD COLUMN IF NOT EXISTS key_mask VARCHAR(40) NOT NULL DEFAULT '',
    ADD COLUMN IF NOT EXISTS ip_whitelisted BOOLEAN NOT NULL DEFAULT FALSE,
    ADD COLUMN IF NOT EXISTS last_balance_usdt NUMERIC(20,6),
    ADD COLUMN IF NOT EXISTS last_synced_at TIMESTAMPTZ;

-- قفل‌ها و فیلترهای اشتراک که در وب تنظیم می‌شوند
ALTER TABLE copy_subscriptions
    ADD COLUMN IF NOT EXISTS exchange_key_id UUID REFERENCES exchange_api_keys(id),
    ADD COLUMN IF NOT EXISTS market_type VARCHAR(10) NOT NULL DEFAULT 'FUTURES' CHECK (market_type IN ('SPOT', 'FUTURES')),
    ADD COLUMN IF NOT EXISTS min_confidence NUMERIC(5,2) NOT NULL DEFAULT 0,
    ADD COLUMN IF NOT EXISTS name VARCHAR(120) NOT NULL DEFAULT '';

ALTER TABLE strategies
    ADD COLUMN IF NOT EXISTS entry_threshold NUMERIC(5,2) NOT NULL DEFAULT 60,
    ADD COLUMN IF NOT EXISTS exit_threshold NUMERIC(5,2) NOT NULL DEFAULT 45,
    ADD COLUMN IF NOT EXISTS allow_short BOOLEAN NOT NULL DEFAULT TRUE,
    ADD COLUMN IF NOT EXISTS backtest_summary JSONB;

CREATE TABLE IF NOT EXISTS activity_log (
    id BIGSERIAL PRIMARY KEY,
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    tone VARCHAR(10) NOT NULL DEFAULT 'info',
    title TEXT NOT NULL,
    body TEXT NOT NULL DEFAULT '',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS activity_user_idx ON activity_log(user_id, created_at DESC);

-- درخواست‌های توقف اضطراری؛ execution-engine آن‌ها را با اولویت بالا برمی‌دارد
CREATE TABLE IF NOT EXISTS panic_requests (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    pause_bots BOOLEAN NOT NULL DEFAULT TRUE,
    -- NULL = همه پوزیشن‌ها؛ در غیر این صورت فقط همین معامله (بستن دستی یک پوزیشن از وب)
    symbol VARCHAR(40),
    trade_id UUID REFERENCES trades_ledger(id),
    source VARCHAR(10) NOT NULL CHECK (source IN ('WEB', 'TELEGRAM')),
    status VARCHAR(12) NOT NULL DEFAULT 'QUEUED' CHECK (status IN ('QUEUED', 'RUNNING', 'DONE', 'PARTIAL', 'FAILED')),
    result JSONB,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    finished_at TIMESTAMPTZ
);

-- تنظیمات اعلان تلگرام که در وب انتخاب می‌شوند
ALTER TABLE telegram_links
    ADD COLUMN IF NOT EXISTS prefs JSONB NOT NULL DEFAULT '{"signals": true, "trades": true, "risk": true, "daily": false}';

-- برداشت‌های غیرکارمزدی از Fuel (اشتراک Pro)؛ کارمزد عملکرد در fee_ledger است
CREATE TABLE IF NOT EXISTS fuel_charges (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    kind VARCHAR(10) NOT NULL CHECK (kind IN ('PRO')),
    amount_usdt NUMERIC(20,6) NOT NULL CHECK (amount_usdt > 0),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- نوع Auto-Bot: TREND = ربات روند BTC/ETH (engine/trend.py)، SIGNALS = سیگنال‌های ۵لایه تک‌کوین
ALTER TABLE copy_subscriptions
    ADD COLUMN IF NOT EXISTS bot_kind VARCHAR(10) NOT NULL DEFAULT 'SIGNALS' CHECK (bot_kind IN ('TREND', 'SIGNALS'));
