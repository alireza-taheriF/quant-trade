import pytest

pytest.importorskip("fastapi")
from fastapi.testclient import TestClient  # noqa: E402

import os  # noqa: E402

os.environ["QUANT_API_KEYS"] = "test-key-1,test-key-2"
from engine.api import app  # noqa: E402

client = TestClient(app, headers={"X-API-Key": "test-key-2"})
anon = TestClient(app)


def test_requests_without_key_are_rejected():
    assert anon.get("/health").status_code == 200
    body = {"margin_usd": 100, "leverage": 2, "entry_price": 10, "target_price": 11, "stop_loss": 9, "side": "LONG"}
    assert anon.post("/api/v1/calculator/pnl", json=body).status_code == 401
    assert anon.post("/api/v1/calculator/pnl", json=body, headers={"X-API-Key": "wrong"}).status_code == 401
    assert client.post("/api/v1/calculator/pnl", json=body).status_code == 200


def test_missing_key_config_fails_closed(monkeypatch):
    monkeypatch.setenv("QUANT_API_KEYS", "")
    body = {"margin_usd": 100, "leverage": 2, "entry_price": 10, "target_price": 11, "stop_loss": 9, "side": "LONG"}
    assert client.post("/api/v1/calculator/pnl", json=body).status_code == 503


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
    assert report["total_trades"] == 1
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


def test_trend_endpoint():
    import numpy as np
    up = list(np.linspace(100, 200, 260))
    down = list(np.linspace(200, 100, 260))
    r = client.post("/api/v1/trend/allocation", json={"btc_closes": up, "eth_closes": down})
    assert r.status_code == 200
    body = r.json()
    assert body["btc_weight"] > 0 > body["eth_weight"]
    assert anon.post("/api/v1/trend/allocation", json={"btc_closes": up, "eth_closes": down}).status_code == 401
    assert client.post("/api/v1/trend/allocation", json={"btc_closes": up[:50], "eth_closes": down[:50]}).status_code == 422
