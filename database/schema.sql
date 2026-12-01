CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
-- TimescaleDB در فایل 02_timescale.sql فعال می‌شود تا این فایل روی Postgres ساده هم تست شود.

-- ۱. کاربران و اتصال تلگرام
CREATE TABLE users (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    email VARCHAR(255) UNIQUE NOT NULL,
    password_hash TEXT NOT NULL,
    full_name VARCHAR(120),
    role VARCHAR(20) NOT NULL DEFAULT 'TRADER' CHECK (role IN ('TRADER', 'MASTER', 'ADMIN')),
    plan VARCHAR(20) NOT NULL DEFAULT 'FREE' CHECK (plan IN ('FREE', 'PRO')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE telegram_links (
    user_id UUID PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    telegram_chat_id BIGINT UNIQUE,
    link_token VARCHAR(64) UNIQUE NOT NULL,
    min_confidence_alert NUMERIC(5,2) DEFAULT 75.00,
    is_active BOOLEAN NOT NULL DEFAULT FALSE,
    linked_at TIMESTAMPTZ
);

-- ۲. کلیدهای API صرافی (رمزنگاری‌شده با AES-256-GCM)
CREATE TABLE exchange_api_keys (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    exchange VARCHAR(20) NOT NULL CHECK (exchange IN ('COINEX', 'BINGX', 'TOOBIT', 'LBANK')),
    -- هر فیلد IV و authTag مستقل دارد. یک IV مشترک برای دو متن با یک کلید در GCM
    -- محرمانگی هر دو را از بین می‌برد. AAD = user_id:exchange:field
    api_key_encrypted TEXT NOT NULL,
    api_key_iv_hex CHAR(24) NOT NULL,
    api_key_auth_tag_hex CHAR(32) NOT NULL,
    api_secret_encrypted TEXT NOT NULL,
    api_secret_iv_hex CHAR(24) NOT NULL,
    api_secret_auth_tag_hex CHAR(32) NOT NULL,
    master_key_version SMALLINT NOT NULL DEFAULT 1,  -- برای چرخش کلید اصلی KMS
    is_sub_account BOOLEAN NOT NULL DEFAULT FALSE,   -- کپی‌ترید فقط روی ساب‌اکانت اختصاصی
    withdraw_disabled_verified BOOLEAN NOT NULL DEFAULT FALSE,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE(user_id, exchange),
    -- کلیدی که عدم دسترسی برداشتش تأیید نشده نمی‌تواند فعال باشد
    CHECK (NOT is_active OR withdraw_disabled_verified)
);

-- ۳. ۲۰۰ کوین برتر، فاندامنتال و کندل‌ها
CREATE TABLE coins (
    symbol VARCHAR(20) PRIMARY KEY,
    name VARCHAR(100) NOT NULL,
    cmc_rank INT NOT NULL,
    market_cap_usd NUMERIC(24,2),
    category VARCHAR(60),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE coin_fundamentals (
    symbol VARCHAR(20) PRIMARY KEY REFERENCES coins(symbol) ON DELETE CASCADE,
    backers_json JSONB NOT NULL DEFAULT '[]'::jsonb,
    vc_tier_score NUMERIC(5,2) NOT NULL DEFAULT 50.0,
    total_raised_usd NUMERIC(20,2) DEFAULT 0,
    next_unlock_date TIMESTAMPTZ,
    next_unlock_pct NUMERIC(6,3) DEFAULT 0,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE candles_ohlcv (
    time TIMESTAMPTZ NOT NULL,
    symbol VARCHAR(20) NOT NULL REFERENCES coins(symbol) ON DELETE CASCADE,
    timeframe VARCHAR(10) NOT NULL,
    open NUMERIC(20,8) NOT NULL,
    high NUMERIC(20,8) NOT NULL,
    low NUMERIC(20,8) NOT NULL,
    close NUMERIC(20,8) NOT NULL,
    volume NUMERIC(28,8) NOT NULL,
    funding_rate NUMERIC(12,8) DEFAULT 0,
    open_interest NUMERIC(24,2) DEFAULT 0,
    -- فقط کندل پایه 15m ذخیره می‌شود؛ 1h/4h/1d از Continuous Aggregate می‌آیند (02_timescale.sql)
    CHECK (timeframe = '15m'),
    CHECK (high >= low),
    PRIMARY KEY (symbol, timeframe, time)
);

-- ۴. استراتژی‌های شخصی‌سازی‌شده و سیگنال‌ها
CREATE TABLE strategies (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID REFERENCES users(id) ON DELETE CASCADE,
    name VARCHAR(120) NOT NULL,
    horizon VARCHAR(20) NOT NULL CHECK (horizon IN ('SHORT_TERM', 'LONG_TERM')),
    w_fundamental NUMERIC(4,3) NOT NULL,
    w_technical NUMERIC(4,3) NOT NULL,
    w_derivatives NUMERIC(4,3) NOT NULL,
    w_news NUMERIC(4,3) NOT NULL,
    w_sentiment NUMERIC(4,3) NOT NULL,
    max_leverage INT NOT NULL DEFAULT 5,
    risk_per_trade_pct NUMERIC(5,2) NOT NULL DEFAULT 2.00,
    daily_stop_loss_pct NUMERIC(5,2) NOT NULL DEFAULT 5.00,
    is_system_default BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE signals (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    symbol VARCHAR(20) NOT NULL REFERENCES coins(symbol),
    horizon VARCHAR(20) NOT NULL,
    direction VARCHAR(10) NOT NULL CHECK (direction IN ('LONG', 'SHORT', 'NEUTRAL')),
    total_score NUMERIC(5,2) NOT NULL,
    confidence_score NUMERIC(5,2) NOT NULL,
    entry_low NUMERIC(20,8) NOT NULL,
    entry_high NUMERIC(20,8) NOT NULL,
    stop_loss NUMERIC(20,8) NOT NULL,
    tp1 NUMERIC(20,8) NOT NULL,
    tp2 NUMERIC(20,8) NOT NULL,
    tp3 NUMERIC(20,8) NOT NULL,
    factor_breakdown JSONB NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ۵. مارکت‌پلیس تریدرهای مرجع و کپی‌ترید
CREATE TABLE master_profiles (
    user_id UUID PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    display_name VARCHAR(100) NOT NULL,
    bio TEXT,
    verified BOOLEAN NOT NULL DEFAULT FALSE,
    roi_30d_pct NUMERIC(10,2) DEFAULT 0,
    win_rate_pct NUMERIC(5,2) DEFAULT 0,
    max_drawdown_pct NUMERIC(5,2) DEFAULT 0,
    followers_count INT DEFAULT 0,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE copy_subscriptions (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    follower_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    source_type VARCHAR(20) NOT NULL CHECK (source_type IN ('AUTO_BOT', 'MASTER')),
    master_id UUID REFERENCES master_profiles(user_id),
    strategy_id UUID REFERENCES strategies(id),
    allocation_pct NUMERIC(5,2) NOT NULL DEFAULT 10.00,
    max_leverage INT NOT NULL DEFAULT 5,
    daily_stop_loss_pct NUMERIC(5,2) NOT NULL DEFAULT 5.00,
    max_slippage_pct NUMERIC(5,3) NOT NULL DEFAULT 0.500,
    status VARCHAR(20) NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE', 'PAUSED_RISK', 'PAUSED_LOW_FUEL', 'STOPPED')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE trades_ledger (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    subscription_id UUID NOT NULL REFERENCES copy_subscriptions(id),
    user_id UUID NOT NULL REFERENCES users(id),
    exchange VARCHAR(20) NOT NULL,
    symbol VARCHAR(40) NOT NULL,
    market_type VARCHAR(10) NOT NULL CHECK (market_type IN ('SPOT', 'FUTURES')),
    side VARCHAR(10) NOT NULL CHECK (side IN ('LONG', 'SHORT')),
    leverage INT NOT NULL DEFAULT 1,
    -- شناسه سفارش ورود با پیشوند qt-؛ UNIQUE تا retry صف سفارش تکراری ثبت نکند
    client_order_id VARCHAR(64) UNIQUE NOT NULL,
    qty NUMERIC(28,10) NOT NULL CHECK (qty > 0),
    entry_price NUMERIC(20,8) NOT NULL,
    exit_price NUMERIC(20,8),
    margin_usd NUMERIC(20,4) NOT NULL,
    net_pnl_usd NUMERIC(20,6) DEFAULT 0,
    status VARCHAR(15) NOT NULL DEFAULT 'OPEN' CHECK (status IN ('OPEN', 'CLOSED', 'LIQUIDATED')),
    close_source VARCHAR(15) CHECK (close_source IN ('BOT', 'MANUAL', 'LIQUIDATION', 'MIXED')),
    opened_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    closed_at TIMESTAMPTZ,
    settled_at TIMESTAMPTZ
);
CREATE INDEX idx_trades_open ON trades_ledger (user_id, symbol) WHERE status = 'OPEN';
CREATE INDEX idx_trades_unsettled ON trades_ledger (closed_at) WHERE status <> 'OPEN' AND settled_at IS NULL;

CREATE INDEX idx_subscriptions_fanout ON copy_subscriptions (master_id) WHERE status = 'ACTIVE';

-- ۶. کیف پول کارمزد (Fuel Wallet) و قانون سقف تاریخی سود (High-Water Mark)
CREATE TABLE fuel_wallets (
    user_id UUID PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    -- موجودی کارمزد دنبال‌کننده؛ منفی یعنی بدهی که با شارژ بعدی تسویه می‌شود
    balance_usdt NUMERIC(20,6) NOT NULL DEFAULT 0,
    -- درآمد قابل برداشت همین کاربر وقتی خودش تریدر مرجع است
    master_earnings_usdt NUMERIC(20,6) NOT NULL DEFAULT 0 CHECK (master_earnings_usdt >= 0),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE hwm_trackers (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    subscription_id UUID UNIQUE NOT NULL REFERENCES copy_subscriptions(id) ON DELETE CASCADE,
    cumulative_pnl_usdt NUMERIC(20,6) NOT NULL DEFAULT 0,
    high_water_mark_usdt NUMERIC(20,6) NOT NULL DEFAULT 0,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CHECK (high_water_mark_usdt >= 0)
);

CREATE TABLE fee_ledger (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    subscription_id UUID NOT NULL REFERENCES copy_subscriptions(id),
    -- هر معامله دقیقاً یک بار تسویه می‌شود
    trade_id UUID UNIQUE NOT NULL REFERENCES trades_ledger(id),
    follower_id UUID NOT NULL REFERENCES users(id),
    master_id UUID REFERENCES users(id),
    trade_net_pnl_usdt NUMERIC(20,6) NOT NULL,
    profit_above_hwm_usdt NUMERIC(20,6) NOT NULL,
    total_fee_usdt NUMERIC(20,6) NOT NULL,
    platform_fee_usdt NUMERIC(20,6) NOT NULL,
    master_fee_usdt NUMERIC(20,6) NOT NULL DEFAULT 0,
    collected_fee_usdt NUMERIC(20,6) NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CHECK (platform_fee_usdt + master_fee_usdt = total_fee_usdt)
);

-- کارمزدی که موقع تسویه Fuel کافی برایش نبود
CREATE TABLE fee_receivables (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    fee_id UUID NOT NULL REFERENCES fee_ledger(id),
    follower_id UUID NOT NULL REFERENCES users(id),
    master_id UUID REFERENCES users(id),
    master_outstanding_usdt NUMERIC(20,6) NOT NULL DEFAULT 0 CHECK (master_outstanding_usdt >= 0),
    platform_outstanding_usdt NUMERIC(20,6) NOT NULL DEFAULT 0 CHECK (platform_outstanding_usdt >= 0),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX idx_receivables_open ON fee_receivables (follower_id, created_at)
    WHERE master_outstanding_usdt + platform_outstanding_usdt > 0;

-- واریزهای Fuel؛ tx_ref (هش تراکنش بلاک‌چین یا شناسه درگاه) UNIQUE تا وبهوک تکراری دوبار شارژ نکند
CREATE TABLE fuel_deposits (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID NOT NULL REFERENCES users(id),
    source VARCHAR(20) NOT NULL CHECK (source IN ('TRC20', 'BEP20', 'RIAL_GATEWAY', 'CRYPTO_GATEWAY', 'ADMIN')),
    tx_ref VARCHAR(128) NOT NULL,
    amount_usdt NUMERIC(20,6) NOT NULL CHECK (amount_usdt > 0),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (source, tx_ref)
);

-- ۷. توابع تسویه اتمیک در settlement.sql و سیاست‌های TimescaleDB در timescale.sql هستند.
