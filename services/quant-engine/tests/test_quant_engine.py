from engine.formula import (
    FactorWeights,
    NewsItem,
    calculate_trade_pnl,
    compute_atr,
    compute_news_score,
    generate_signal,
    run_backtest,
)


def test_news_time_decay_prefers_recent_news():
    recent_pos = NewsItem(sentiment=1.0, impact=1.0, hours_ago=0.5)
    old_neg = NewsItem(sentiment=-1.0, impact=1.0, hours_ago=48.0)
    score = compute_news_score([recent_pos, old_neg], horizon="SHORT_TERM")
    assert score > 80.0


def test_signal_generation_long_and_confidence():
    result = generate_signal(
        symbol="BTC",
        current_price=90000.0,
        atr=1200.0,
        fundamental_score=85.0,
        technical_score=82.0,
        derivatives_score=80.0,
        news_items=[NewsItem(sentiment=0.8, impact=0.9, hours_ago=1.0)],
        fear_greed_index=20.0,  # ترس شدید -> امتیاز سنتیمنت 80
        historical_accuracy_pct=78.0,
        horizon="SHORT_TERM",
    )
    assert result["direction"] == "LONG"
    assert result["total_score"] >= 80.0
    # نرخ برد واقعی از جدول اندازه‌گیری‌شده، نه فرمول؛ با تعداد نمونه
    assert result["confidence_score"] == result["win_rate_pct"]
    assert 0 < result["win_rate_pct"] < 100
    assert result["win_rate_samples"] > 30
    pr = result["price_range"]
    assert pr["stop_loss"] < pr["entry_low"] < pr["entry_high"] < pr["tp1"] < pr["tp2"] < pr["tp3"]


def test_custom_weights_override():
    # وزن ۱۰۰٪ روی فاندامنتال ضعیف باید سیگنال را SHORT کند
    custom = FactorWeights(fundamental=1.0, technical=0.0, derivatives=0.0, news=0.0, sentiment=0.0)
    result = generate_signal(
        symbol="SOL",
        current_price=180.0,
        atr=5.0,
        fundamental_score=20.0,
        technical_score=95.0,
        derivatives_score=95.0,
        news_items=[],
        fear_greed_index=10.0,
        historical_accuracy_pct=70.0,
        custom_weights=custom,
    )
    assert result["direction"] == "SHORT"
    assert result["total_score"] == 20.0
    assert result["price_range"]["stop_loss"] > result["price_range"]["tp1"]


def test_futures_pnl_and_liquidation():
    res = calculate_trade_pnl(
        margin_usd=1000.0,
        leverage=10,
        entry_price=100.0,
        target_price=105.0,
        stop_loss=98.0,
        side="LONG",
        market_type="FUTURES",
        hold_hours=24.0,
    )
    # پوزیشن 10000 دلاری -> سود ناخالص 500، کارمزد 10، فاندینگ 3 -> سود خالص 487
    assert res["position_size_usd"] == 10000.0
    assert res["net_profit_usd"] == 487.0
    assert res["liquidation_price"] == 90.5
    assert res["risk_reward_ratio"] > 2.0


def test_atr_calculation():
    highs = [105, 110, 112, 115]
    lows = [95, 100, 104, 108]
    closes = [100, 108, 110, 112]
    atr = compute_atr(highs, lows, closes, period=3)
    assert atr > 0


def test_backtest_positive_trend():
    closes = [100, 105, 112, 120, 118, 125, 130]
    scores = [50, 65, 70, 75, 40, 68, 42]
    report = run_backtest(closes, scores, initial_capital=10000.0)
    # سیگنال کندل ۱ در کندل ۲ (۱۱۲) پر می‌شود، خروج کندل ۴ در کندل ۵ (۱۲۵).
    # ورود دوم (سیگنال کندل ۵) در کندل ۶ پر می‌شود و تا انتها باز می‌ماند.
    assert report["total_trades"] == 1
    assert report["open_position"] == "LONG"
    assert report["final_capital"] > 10000.0
    assert report["win_rate_pct"] == 100.0


def test_backtest_same_bar_execution_is_more_optimistic():
    closes = [100, 105, 112, 120, 118, 125, 130]
    scores = [50, 65, 70, 75, 40, 68, 42]
    lagged = run_backtest(closes, scores)
    same_bar = run_backtest(closes, scores, execution_lag=0)
    assert same_bar["total_trades"] == 2
    assert same_bar["realized_capital"] > lagged["realized_capital"]


def test_backtest_drawdown_is_marked_to_market():
    # پوزیشن وسط راه ۳۰٪ زیان می‌بیند و بعد با سود بسته می‌شود.
    closes = [100, 100, 100, 70, 70, 110, 110]
    scores = [70, 70, 70, 70, 70, 30, 30]
    report = run_backtest(closes, scores)
    assert report["win_rate_pct"] == 100.0
    assert report["max_drawdown_pct"] >= 29.0


def test_backtest_short_side():
    closes = [100, 100, 95, 90, 85, 80, 80]
    scores = [30, 30, 30, 30, 60, 60, 60]
    report = run_backtest(closes, scores, allow_short=True)
    assert report["total_trades"] == 1
    assert report["win_rate_pct"] == 100.0
    assert report["final_capital"] > 10000.0


def test_single_stale_news_stays_near_neutral():
    stale = NewsItem(sentiment=1.0, impact=1.0, hours_ago=120.0)
    assert 49.0 <= compute_news_score([stale], horizon="SHORT_TERM") <= 52.0
    fresh = NewsItem(sentiment=1.0, impact=1.0, hours_ago=0.0)
    assert compute_news_score([fresh], horizon="SHORT_TERM") >= 85.0


def test_neutral_signal_is_not_actionable():
    result = generate_signal(
        symbol="ETH", current_price=3000.0, atr=50.0,
        fundamental_score=50, technical_score=50, derivatives_score=50,
        news_items=[], fear_greed_index=50, historical_accuracy_pct=60,
    )
    assert result["direction"] == "NEUTRAL"
    assert result["actionable"] is False






def test_measured_win_rate_lookup_and_neutral():
    from engine.winrate import measured_win_rate
    rate, n = measured_win_rate("SHORT_TERM", "LONG", 61.0)
    assert rate is not None and n > 0
    # شورت با امتیاز ۳۹ یعنی قدرت ۶۱ در جهت شورت
    assert measured_win_rate("SHORT_TERM", "SHORT", 39.0)[1] > 0
    assert measured_win_rate("SHORT_TERM", "NEUTRAL", 50.0) == (None, 0)
    assert measured_win_rate("SHORT_TERM", "LONG", 100.0)[1] > 0
