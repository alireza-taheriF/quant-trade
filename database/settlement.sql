-- تسویه اتمیک کارمزد High-Water Mark
-- همان منطق services/execution-engine/src/hwm.ts، ولی داخل یک تراکنش با قفل ردیفی.
-- ترتیب قفل‌ها همیشه: trade → hwm_tracker → wallets (مرتب بر اساس user_id)
-- تا دو تسویه هم‌زمان (مثلاً دنبال‌کننده‌ای که خودش هم Master است) بن‌بست نسازند.

CREATE OR REPLACE FUNCTION settle_trade(p_trade_id UUID)
RETURNS fee_ledger
LANGUAGE plpgsql AS $$
DECLARE
    t trades_ledger%ROWTYPE;
    sub copy_subscriptions%ROWTYPE;
    h hwm_trackers%ROWTYPE;
    existing fee_ledger%ROWTYPE;
    result fee_ledger%ROWTYPE;
    r_total NUMERIC; r_master NUMERIC;
    new_cum NUMERIC; profit NUMERIC := 0;
    fee NUMERIC := 0; m_fee NUMERIC := 0; p_fee NUMERIC := 0;
    fuel NUMERIC; collected NUMERIC; m_now NUMERIC;
    master_user UUID;
BEGIN
    SELECT * INTO t FROM trades_ledger WHERE id = p_trade_id FOR UPDATE;
    IF NOT FOUND THEN RAISE EXCEPTION 'TRADE_NOT_FOUND %', p_trade_id; END IF;

    -- تکرار تسویه (retry صف) همان نتیجه قبلی را برمی‌گرداند
    SELECT * INTO existing FROM fee_ledger WHERE trade_id = p_trade_id;
    IF FOUND THEN RETURN existing; END IF;

    IF t.status = 'OPEN' THEN RAISE EXCEPTION 'TRADE_STILL_OPEN %', p_trade_id; END IF;

    SELECT * INTO sub FROM copy_subscriptions WHERE id = t.subscription_id;
    master_user := CASE WHEN sub.source_type = 'MASTER' THEN sub.master_id END;

    IF sub.source_type = 'MASTER' THEN r_total := 0.20; r_master := 0.14;
    ELSE r_total := 0.15; r_master := 0; END IF;

    INSERT INTO hwm_trackers (subscription_id) VALUES (t.subscription_id)
        ON CONFLICT (subscription_id) DO NOTHING;
    SELECT * INTO h FROM hwm_trackers WHERE subscription_id = t.subscription_id FOR UPDATE;

    INSERT INTO fuel_wallets (user_id) VALUES (t.user_id) ON CONFLICT DO NOTHING;
    IF master_user IS NOT NULL THEN
        INSERT INTO fuel_wallets (user_id) VALUES (master_user) ON CONFLICT DO NOTHING;
    END IF;
    PERFORM 1 FROM fuel_wallets
        WHERE user_id IN (t.user_id, master_user)
        ORDER BY user_id FOR UPDATE;
    SELECT balance_usdt INTO fuel FROM fuel_wallets WHERE user_id = t.user_id;

    new_cum := h.cumulative_pnl_usdt + t.net_pnl_usd;
    IF new_cum > h.high_water_mark_usdt THEN
        profit := new_cum - h.high_water_mark_usdt;
        fee := round(profit * r_total, 6);
        m_fee := round(profit * r_master, 6);
        p_fee := fee - m_fee;
    END IF;

    collected := LEAST(fee, GREATEST(fuel, 0));
    m_now := CASE WHEN fee > 0 THEN trunc(m_fee * collected / fee, 6) ELSE 0 END;

    UPDATE hwm_trackers
       SET cumulative_pnl_usdt = new_cum,
           high_water_mark_usdt = GREATEST(high_water_mark_usdt, new_cum),
           updated_at = NOW()
     WHERE id = h.id;

    UPDATE fuel_wallets SET balance_usdt = balance_usdt - fee, updated_at = NOW()
     WHERE user_id = t.user_id;
    IF m_now > 0 THEN
        UPDATE fuel_wallets SET master_earnings_usdt = master_earnings_usdt + m_now, updated_at = NOW()
         WHERE user_id = master_user;
    END IF;

    INSERT INTO fee_ledger (subscription_id, trade_id, follower_id, master_id, trade_net_pnl_usdt,
                            profit_above_hwm_usdt, total_fee_usdt, platform_fee_usdt, master_fee_usdt,
                            collected_fee_usdt)
    VALUES (t.subscription_id, t.id, t.user_id, master_user, t.net_pnl_usd,
            profit, fee, p_fee, m_fee, collected)
    RETURNING * INTO result;

    IF collected < fee THEN
        INSERT INTO fee_receivables (fee_id, follower_id, master_id,
                                     master_outstanding_usdt, platform_outstanding_usdt)
        VALUES (result.id, t.user_id, master_user,
                m_fee - m_now, (fee - collected) - (m_fee - m_now));
    END IF;

    IF fuel - fee <= 0 THEN
        UPDATE copy_subscriptions SET status = 'PAUSED_LOW_FUEL'
         WHERE follower_id = t.user_id AND status = 'ACTIVE';
    END IF;

    UPDATE trades_ledger SET settled_at = NOW() WHERE id = t.id;
    RETURN result;
END;
$$;

-- شارژ Fuel: idempotent روی (source, tx_ref)، بدهی معوق را FIFO تسویه می‌کند
-- و اشتراک‌های PAUSED_LOW_FUEL را دوباره فعال می‌کند.
CREATE OR REPLACE FUNCTION credit_fuel(p_user UUID, p_source VARCHAR, p_tx_ref VARCHAR, p_amount NUMERIC)
RETURNS NUMERIC
LANGUAGE plpgsql AS $$
DECLARE
    old_balance NUMERIC;
    debt_paid NUMERIC;
    rec fee_receivables%ROWTYPE;
    pay NUMERIC; m_pay NUMERIC; outstanding NUMERIC;
    new_balance NUMERIC;
BEGIN
    INSERT INTO fuel_deposits (user_id, source, tx_ref, amount_usdt)
    VALUES (p_user, p_source, p_tx_ref, p_amount)
    ON CONFLICT (source, tx_ref) DO NOTHING;
    IF NOT FOUND THEN
        SELECT balance_usdt INTO new_balance FROM fuel_wallets WHERE user_id = p_user;
        RETURN new_balance;  -- وبهوک تکراری
    END IF;

    INSERT INTO fuel_wallets (user_id) VALUES (p_user) ON CONFLICT DO NOTHING;
    -- همه کیف پول‌های درگیر (کاربر + تریدرهای طلبکار) یک‌جا و به ترتیب user_id
    -- قفل می‌شوند؛ همان ترتیبی که settle_trade دارد، پس بن‌بست ساخته نمی‌شود.
    PERFORM 1 FROM fuel_wallets
     WHERE user_id = p_user
        OR user_id IN (SELECT master_id FROM fee_receivables
                        WHERE follower_id = p_user AND master_outstanding_usdt > 0)
     ORDER BY user_id FOR UPDATE;
    SELECT balance_usdt INTO old_balance FROM fuel_wallets WHERE user_id = p_user;

    debt_paid := LEAST(p_amount, GREATEST(-old_balance, 0));

    FOR rec IN
        SELECT * FROM fee_receivables
         WHERE follower_id = p_user AND master_outstanding_usdt + platform_outstanding_usdt > 0
         ORDER BY created_at, id FOR UPDATE
    LOOP
        EXIT WHEN debt_paid <= 0;
        outstanding := rec.master_outstanding_usdt + rec.platform_outstanding_usdt;
        pay := LEAST(debt_paid, outstanding);
        m_pay := trunc(rec.master_outstanding_usdt * pay / outstanding, 6);
        UPDATE fee_receivables
           SET master_outstanding_usdt = master_outstanding_usdt - m_pay,
               platform_outstanding_usdt = platform_outstanding_usdt - (pay - m_pay)
         WHERE id = rec.id;
        IF m_pay > 0 THEN
            UPDATE fuel_wallets SET master_earnings_usdt = master_earnings_usdt + m_pay, updated_at = NOW()
             WHERE user_id = rec.master_id;
        END IF;
        debt_paid := debt_paid - pay;
    END LOOP;

    UPDATE fuel_wallets SET balance_usdt = balance_usdt + p_amount, updated_at = NOW()
     WHERE user_id = p_user
    RETURNING balance_usdt INTO new_balance;

    IF new_balance > 0 THEN
        UPDATE copy_subscriptions SET status = 'ACTIVE'
         WHERE follower_id = p_user AND status = 'PAUSED_LOW_FUEL';
    END IF;
    RETURN new_balance;
END;
$$;
