from fastapi.testclient import TestClient
from engine.api import app
from engine.formula import (
    FactorWeights,
    NewsItem,
    calculate_trade_pnl,
    compute_atr,
    compute_news_score,
    generate_signal,
    run_backtest,
)

client = TestClient(app)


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
    assert result["confidence_score"] >= 80.0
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
    assert report["total_trades"] == 2
    assert report["final_capital"] > 10000.0
    assert report["win_rate_pct"] == 100.0


def test_fastapi_endpoints():
    resp = client.get("/health")
    assert resp.status_code == 200
    assert resp.json()["status"] == "ok"


def test_analyze_endpoint_returns_long_signal():
    resp = client.post(
        "/api/v1/analyze",
        json={
            "symbol": "btc",
            "current_price": 90000,
            "atr": 1200,
            "fundamental_score": 85,
            "technical_score": 82,
            "derivatives_score": 80,
            "news_items": [{"sentiment": 0.8, "impact": 0.9, "hours_ago": 1}],
            "fear_greed_index": 20,
            "historical_accuracy_pct": 78,
            "horizon": "SHORT_TERM",
        },
    )
    assert resp.status_code == 200
    body = resp.json()
    assert body["symbol"] == "BTC"
    assert body["direction"] == "LONG"
    assert body["factors"]["sentiment"] == 80.0
    assert body["price_range"]["tp3"] > body["price_range"]["tp1"]


def test_pnl_and_backtest_endpoints():
    pnl = client.post(
        "/api/v1/calculator/pnl",
        json={
            "margin_usd": 1000,
            "leverage": 10,
            "entry_price": 100,
            "target_price": 105,
            "stop_loss": 98,
            "side": "LONG",
            "market_type": "FUTURES",
            "hold_hours": 24,
        },
    )
    assert pnl.status_code == 200
    assert pnl.json()["net_profit_usd"] == 487.0
    assert pnl.json()["liquidation_price"] == 90.5

    backtest = client.post(
        "/api/v1/backtest",
        json={
            "closes": [100, 105, 112, 120, 118, 125, 130],
            "scores": [50, 65, 70, 75, 40, 68, 42],
            "initial_capital": 10000,
        },
    )
    assert backtest.status_code == 200
    report = backtest.json()
    assert report["total_trades"] == 2
    assert report["win_rate_pct"] == 100.0


def test_analyze_rejects_non_positive_price():
    resp = client.post(
        "/api/v1/analyze",
        json={
            "symbol": "ETH",
            "current_price": 0,
            "atr": 10,
            "fundamental_score": 50,
            "technical_score": 50,
            "derivatives_score": 50,
            "fear_greed_index": 50,
            "historical_accuracy_pct": 50,
        },
    )
    assert resp.status_code == 422
