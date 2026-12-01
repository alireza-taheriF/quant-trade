-- اجرای: psql -v ON_ERROR_STOP=1 -f schema.sql -f settlement.sql -f tests/settlement_test.sql
-- همان سناریوهای tests/hwm_and_risk.test.ts روی تابع SQL
BEGIN;
INSERT INTO users (id, email, password_hash, role) VALUES
  ('00000000-0000-0000-0000-00000000000a', 'master@t', 'x', 'MASTER'),
  ('00000000-0000-0000-0000-00000000000b', 'follower@t', 'x', 'TRADER');
INSERT INTO master_profiles (user_id, display_name) VALUES ('00000000-0000-0000-0000-00000000000a', 'M');
INSERT INTO copy_subscriptions (id, follower_id, source_type, master_id) VALUES
  ('00000000-0000-0000-0000-0000000000c1', '00000000-0000-0000-0000-00000000000b', 'MASTER',
   '00000000-0000-0000-0000-00000000000a');
SELECT credit_fuel('00000000-0000-0000-0000-00000000000b', 'TRC20', 'tx1', 10);

CREATE TEMP TABLE tid (n int, id uuid);
INSERT INTO trades_ledger (subscription_id, user_id, exchange, symbol, market_type, side, client_order_id,
                           qty, entry_price, margin_usd, net_pnl_usd, status)
VALUES ('00000000-0000-0000-0000-0000000000c1', '00000000-0000-0000-0000-00000000000b', 'BINGX',
        'BTC/USDT:USDT', 'FUTURES', 'LONG', 'qt-1', 1, 100, 100, -200, 'CLOSED'),
       ('00000000-0000-0000-0000-0000000000c1', '00000000-0000-0000-0000-00000000000b', 'BINGX',
        'BTC/USDT:USDT', 'FUTURES', 'LONG', 'qt-2', 1, 100, 100, 300, 'CLOSED');

DO $$
DECLARE f fee_ledger; w fuel_wallets; m fuel_wallets; s text; r fee_receivables;
BEGIN
  -- ضرر ۲۰۰: بدون کارمزد
  f := settle_trade((SELECT id FROM trades_ledger WHERE client_order_id = 'qt-1'));
  ASSERT f.total_fee_usdt = 0, 'loss must not be charged';
  -- سود ۳۰۰: فقط ۱۰۰ بالای HWM → کارمزد ۲۰، فقط ۱۰ وصول می‌شود
  f := settle_trade((SELECT id FROM trades_ledger WHERE client_order_id = 'qt-2'));
  ASSERT f.profit_above_hwm_usdt = 100, 'profit above hwm';
  ASSERT f.total_fee_usdt = 20 AND f.master_fee_usdt = 14 AND f.platform_fee_usdt = 6, 'split';
  ASSERT f.collected_fee_usdt = 10, 'collected';
  SELECT * INTO w FROM fuel_wallets WHERE user_id = '00000000-0000-0000-0000-00000000000b';
  SELECT * INTO m FROM fuel_wallets WHERE user_id = '00000000-0000-0000-0000-00000000000a';
  ASSERT w.balance_usdt = -10, 'fuel debt';
  ASSERT m.master_earnings_usdt = 7, 'master gets collected share';
  SELECT status INTO s FROM copy_subscriptions WHERE id = '00000000-0000-0000-0000-0000000000c1';
  ASSERT s = 'PAUSED_LOW_FUEL', 'paused';

  -- تسویه دوباره همان معامله: idempotent
  f := settle_trade((SELECT id FROM trades_ledger WHERE client_order_id = 'qt-2'));
  ASSERT (SELECT count(*) FROM fee_ledger) = 2, 'no duplicate fee';
  ASSERT (SELECT balance_usdt FROM fuel_wallets WHERE user_id = '00000000-0000-0000-0000-00000000000b') = -10, 'no double debit';

  -- شارژ ۵۰: بدهی ۱۰ تسویه، ۷ دلار معوق به تریدر می‌رسد، اشتراک فعال
  PERFORM credit_fuel('00000000-0000-0000-0000-00000000000b', 'TRC20', 'tx2', 50);
  PERFORM credit_fuel('00000000-0000-0000-0000-00000000000b', 'TRC20', 'tx2', 50); -- وبهوک تکراری
  ASSERT (SELECT balance_usdt FROM fuel_wallets WHERE user_id = '00000000-0000-0000-0000-00000000000b') = 40, 'topup';
  ASSERT (SELECT master_earnings_usdt FROM fuel_wallets WHERE user_id = '00000000-0000-0000-0000-00000000000a') = 14, 'master paid in full';
  SELECT * INTO r FROM fee_receivables LIMIT 1;
  ASSERT r.master_outstanding_usdt = 0 AND r.platform_outstanding_usdt = 0, 'receivable cleared';
  ASSERT (SELECT status FROM copy_subscriptions WHERE id = '00000000-0000-0000-0000-0000000000c1') = 'ACTIVE', 'reactivated';
  RAISE NOTICE 'settlement tests passed';
END $$;
ROLLBACK;
