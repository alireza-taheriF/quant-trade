-- واچ‌لیست سمت سرور، هشدارها و آرشیو خبر
-- (بعد از auth.sql اجرا می‌شود)

-- هر کاربر می‌تواند چند واچ‌لیست داشته باشد ("اصلی"، "میم‌کوین‌ها"، ...)
CREATE TABLE IF NOT EXISTS watchlists (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    name VARCHAR(60) NOT NULL DEFAULT 'اصلی',
    position INT NOT NULL DEFAULT 0,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (user_id, name)
);

CREATE TABLE IF NOT EXISTS watchlist_items (
    watchlist_id UUID NOT NULL REFERENCES watchlists(id) ON DELETE CASCADE,
    symbol VARCHAR(20) NOT NULL,
    note VARCHAR(200) NOT NULL DEFAULT '',
    added_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    PRIMARY KEY (watchlist_id, symbol)
);
CREATE INDEX IF NOT EXISTS watchlist_items_symbol_idx ON watchlist_items(symbol);

-- قانون هشدار روی یک کوین. kind:
--   PRICE_ABOVE / PRICE_BELOW        params: {"price": 100000}
--   RSI_ABOVE / RSI_BELOW            params: {"value": 70}
--   BB_BREAK                         شکست باند بالا یا پایین بولینگر
--   ICHIMOKU_CROSS                   ورود/خروج قیمت از ابر ایچیموکو
--   MACD_CROSS                       عوض شدن علامت هیستوگرام MACD
--   SMA_CROSS                        params: {"fast": 50, "slow": 200}  (گلدن/دث کراس)
--   NEWS_SHOCK                       خبر پرشدت درباره این کوین یا کل بازار
--   SIGNAL                           سیگنال جدید مدل درون‌روزی
CREATE TABLE IF NOT EXISTS watch_alerts (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    symbol VARCHAR(20) NOT NULL,
    kind VARCHAR(20) NOT NULL CHECK (kind IN ('PRICE_ABOVE','PRICE_BELOW','RSI_ABOVE','RSI_BELOW','BB_BREAK',
                                              'ICHIMOKU_CROSS','MACD_CROSS','SMA_CROSS','NEWS_SHOCK','SIGNAL')),
    timeframe VARCHAR(4) NOT NULL DEFAULT '1h' CHECK (timeframe IN ('15m','30m','1h','4h','1d')),
    params JSONB NOT NULL DEFAULT '{}'::jsonb,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    cooldown_min INT NOT NULL DEFAULT 60 CHECK (cooldown_min BETWEEN 5 AND 10080),
    -- آخرین وضعیت دیده‌شده، برای تشخیص «عبور» به‌جای تکرار هشدار در هر دور
    last_state VARCHAR(20),
    last_fired_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS watch_alerts_active_idx ON watch_alerts(is_active, symbol);

CREATE TABLE IF NOT EXISTS watch_alert_events (
    id BIGSERIAL PRIMARY KEY,
    alert_id UUID NOT NULL REFERENCES watch_alerts(id) ON DELETE CASCADE,
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    symbol VARCHAR(20) NOT NULL,
    message TEXT NOT NULL,
    price NUMERIC(30,10),
    delivered_telegram BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS watch_alert_events_user_idx ON watch_alert_events(user_id, created_at DESC);

-- آخرین وضعیت اندیکاتورهای هر کوین/تایم‌فریم که worker می‌نویسد و صفحه واچ‌لیست می‌خواند
CREATE TABLE IF NOT EXISTS indicator_snapshots (
    symbol VARCHAR(20) NOT NULL,
    timeframe VARCHAR(4) NOT NULL,
    bar_time TIMESTAMPTZ NOT NULL,
    price NUMERIC(30,10) NOT NULL,
    states JSONB NOT NULL,
    vals JSONB NOT NULL,
    news JSONB NOT NULL DEFAULT '{}'::jsonb,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    PRIMARY KEY (symbol, timeframe)
);

-- آرشیو خبر: هر خبر یک بار (بر اساس URL)، با دسته و وزن محاسبه‌شده. همین آرشیو در آینده
-- داده point-in-time برای بک‌تست لایه خبر است.
CREATE TABLE IF NOT EXISTS news_items (
    id BIGSERIAL PRIMARY KEY,
    url TEXT NOT NULL UNIQUE,
    source VARCHAR(120) NOT NULL,
    title TEXT NOT NULL,
    summary TEXT NOT NULL DEFAULT '',
    published_at TIMESTAMPTZ NOT NULL,
    seen_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    event VARCHAR(40),
    direction SMALLINT,
    severity NUMERIC(4,3),
    confidence NUMERIC(4,3),
    coins JSONB NOT NULL DEFAULT '{}'::jsonb
);
CREATE INDEX IF NOT EXISTS news_items_time_idx ON news_items(published_at DESC);
CREATE INDEX IF NOT EXISTS news_items_event_idx ON news_items(event, published_at DESC);

CREATE TABLE IF NOT EXISTS research_forecasts (
    symbol VARCHAR(20) NOT NULL,
    asof TIMESTAMPTZ NOT NULL,
    model TEXT NOT NULL,
    payload JSONB NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
    PRIMARY KEY (symbol,asof,model)
);
