-- TimescaleDB: کندل‌های 15m به‌صورت Hypertable، فشرده‌سازی، و Continuous Aggregate
--
-- برآورد حجم: ۲۰۰ کوین × ۹۶ کندل در روز × ۳۶۵ ≈ ۷ میلیون ردیف در سال.
-- خام حدود ۱ گیگابایت در سال است و بعد از فشرده‌سازی معمولاً زیر ۱۰۰ مگابایت.
-- پس Retention برای 15m لازم نیست؛ تاریخچه کامل برای بک‌تست و A_hist نگه داشته می‌شود.
-- اگر روزی کندل 1m اضافه شد، فقط برای آن Retention (مثلاً ۹۰ روز) بگذارید.

CREATE EXTENSION IF NOT EXISTS timescaledb;

SELECT create_hypertable('candles_ohlcv', 'time',
                         chunk_time_interval => INTERVAL '7 days',
                         if_not_exists => TRUE);

ALTER TABLE candles_ohlcv SET (
    timescaledb.compress,
    timescaledb.compress_segmentby = 'symbol, timeframe',
    timescaledb.compress_orderby = 'time DESC'
);
-- کندل‌های تازه هنوز ممکن است اصلاح شوند (کندل باز، backfill)؛ بعد از ۷ روز فشرده شوند
SELECT add_compression_policy('candles_ohlcv', INTERVAL '7 days', if_not_exists => TRUE);

-- تایم‌فریم‌های بالاتر از 15m ساخته می‌شوند، نه از صرافی جدا دانلود
CREATE MATERIALIZED VIEW candles_1h WITH (timescaledb.continuous) AS
SELECT time_bucket(INTERVAL '1 hour', time) AS time, symbol,
       first(open, time) AS open, max(high) AS high, min(low) AS low, last(close, time) AS close,
       sum(volume) AS volume, last(funding_rate, time) AS funding_rate, last(open_interest, time) AS open_interest
FROM candles_ohlcv WHERE timeframe = '15m'
GROUP BY 1, 2 WITH NO DATA;

CREATE MATERIALIZED VIEW candles_4h WITH (timescaledb.continuous) AS
SELECT time_bucket(INTERVAL '4 hours', time) AS time, symbol,
       first(open, time) AS open, max(high) AS high, min(low) AS low, last(close, time) AS close,
       sum(volume) AS volume, last(funding_rate, time) AS funding_rate, last(open_interest, time) AS open_interest
FROM candles_ohlcv WHERE timeframe = '15m'
GROUP BY 1, 2 WITH NO DATA;

CREATE MATERIALIZED VIEW candles_1d WITH (timescaledb.continuous) AS
SELECT time_bucket(INTERVAL '1 day', time) AS time, symbol,
       first(open, time) AS open, max(high) AS high, min(low) AS low, last(close, time) AS close,
       sum(volume) AS volume, last(funding_rate, time) AS funding_rate, last(open_interest, time) AS open_interest
FROM candles_ohlcv WHERE timeframe = '15m'
GROUP BY 1, 2 WITH NO DATA;

SELECT add_continuous_aggregate_policy('candles_1h', start_offset => INTERVAL '3 days',
       end_offset => INTERVAL '15 minutes', schedule_interval => INTERVAL '15 minutes');
SELECT add_continuous_aggregate_policy('candles_4h', start_offset => INTERVAL '7 days',
       end_offset => INTERVAL '1 hour', schedule_interval => INTERVAL '1 hour');
SELECT add_continuous_aggregate_policy('candles_1d', start_offset => INTERVAL '30 days',
       end_offset => INTERVAL '1 hour', schedule_interval => INTERVAL '1 hour');

-- خلاصه‌ها هم بعد از یک ماه فشرده شوند
ALTER MATERIALIZED VIEW candles_1h SET (timescaledb.compress = true);
SELECT add_compression_policy('candles_1h', INTERVAL '30 days', if_not_exists => TRUE);
