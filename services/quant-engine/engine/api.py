import hmac
import os
from typing import List, Literal, Optional

from fastapi import Depends, FastAPI, Header, HTTPException
from pydantic import BaseModel, Field

from engine.trend import trend_allocation
from engine.formula import (
    FactorWeights,
    NewsItem,
    calculate_trade_pnl,
    generate_signal,
    run_backtest,
)

app = FastAPI(title="Crypto Quant & Strategy Engine", version="1.1.0")


def _allowed_keys() -> list[str]:
    """کلیدهای مجاز از QUANT_API_KEYS (جداشده با ویرگول). چند کلید برای چرخش بدون قطعی."""
    return [k.strip() for k in os.environ.get("QUANT_API_KEYS", "").split(",") if k.strip()]


def require_api_key(x_api_key: Optional[str] = Header(default=None)) -> None:
    """fail-closed: اگر هیچ کلیدی تنظیم نشده باشد، همه درخواست‌ها رد می‌شوند.
    فقط با QUANT_API_AUTH_DISABLED=1 (برای توسعه محلی) می‌توان آن را خاموش کرد."""
    if os.environ.get("QUANT_API_AUTH_DISABLED") == "1":
        return
    keys = _allowed_keys()
    if not keys:
        raise HTTPException(status_code=503, detail="API keys not configured")
    if not x_api_key or not any(hmac.compare_digest(x_api_key.encode(), k.encode()) for k in keys):
        raise HTTPException(status_code=401, detail="invalid api key")


class NewsPayload(BaseModel):
    sentiment: float = Field(..., ge=-1.0, le=1.0)
    impact: float = Field(..., ge=0.0, le=1.0)
    hours_ago: float = Field(..., ge=0.0)


class WeightsPayload(BaseModel):
    fundamental: float = Field(..., ge=0.0)
    technical: float = Field(..., ge=0.0)
    derivatives: float = Field(..., ge=0.0)
    news: float = Field(..., ge=0.0)
    sentiment: float = Field(..., ge=0.0)


class AnalyzeRequest(BaseModel):
    symbol: str
    current_price: float = Field(..., gt=0)
    atr: float = Field(..., gt=0)
    fundamental_score: float = Field(..., ge=0, le=100)
    technical_score: float = Field(..., ge=0, le=100)
    derivatives_score: float = Field(..., ge=0, le=100)
    news_items: List[NewsPayload] = []
    fear_greed_index: float = Field(..., ge=0, le=100)
    historical_accuracy_pct: float = Field(..., ge=0, le=100)
    horizon: Literal["SHORT_TERM", "LONG_TERM"] = "SHORT_TERM"
    custom_weights: Optional[WeightsPayload] = None


class PnLRequest(BaseModel):
    margin_usd: float = Field(..., gt=0)
    leverage: int = Field(1, ge=1, le=100)
    entry_price: float = Field(..., gt=0)
    target_price: float = Field(..., gt=0)
    stop_loss: float = Field(..., gt=0)
    side: Literal["LONG", "SHORT"]
    market_type: Literal["SPOT", "FUTURES"] = "FUTURES"
    hold_hours: float = Field(24.0, ge=0)


class BacktestRequest(BaseModel):
    closes: List[float]
    scores: List[float]
    initial_capital: float = Field(10000.0, gt=0)
    entry_threshold: float = 60.0
    exit_threshold: float = 45.0
    allow_short: bool = False
    execution_lag: int = Field(1, ge=0, le=5)


@app.get("/health")
def health():
    return {"status": "ok"}


@app.post("/api/v1/analyze", dependencies=[Depends(require_api_key)])
def analyze_coin(req: AnalyzeRequest):
    news = [NewsItem(**n.model_dump()) for n in req.news_items]
    weights = FactorWeights(**req.custom_weights.model_dump()) if req.custom_weights else None
    return generate_signal(
        symbol=req.symbol,
        current_price=req.current_price,
        atr=req.atr,
        fundamental_score=req.fundamental_score,
        technical_score=req.technical_score,
        derivatives_score=req.derivatives_score,
        news_items=news,
        fear_greed_index=req.fear_greed_index,
        historical_accuracy_pct=req.historical_accuracy_pct,
        horizon=req.horizon,
        custom_weights=weights,
    )


@app.post("/api/v1/calculator/pnl", dependencies=[Depends(require_api_key)])
def pnl_calculator(req: PnLRequest):
    return calculate_trade_pnl(
        margin_usd=req.margin_usd,
        leverage=req.leverage,
        entry_price=req.entry_price,
        target_price=req.target_price,
        stop_loss=req.stop_loss,
        side=req.side,
        market_type=req.market_type,
        hold_hours=req.hold_hours,
    )


@app.post("/api/v1/backtest", dependencies=[Depends(require_api_key)])
def backtest_strategy(req: BacktestRequest):
    return run_backtest(
        closes=req.closes,
        scores=req.scores,
        initial_capital=req.initial_capital,
        entry_threshold=req.entry_threshold,
        exit_threshold=req.exit_threshold,
        allow_short=req.allow_short,
        execution_lag=req.execution_lag,
    )


class TrendRequest(BaseModel):
    btc_closes: List[float] = Field(..., min_length=200)
    eth_closes: List[float] = Field(..., min_length=200)


@app.post("/api/v1/trend/allocation", dependencies=[Depends(require_api_key)])
def trend(req: TrendRequest):
    """وزن امروز ربات روند BTC/ETH از قیمت‌های بسته شدن روزانه (قدیمی به جدید، هم‌تراز)."""
    if len(req.btc_closes) != len(req.eth_closes):
        raise HTTPException(status_code=422, detail="closes must be aligned")
    if min(req.btc_closes + req.eth_closes) <= 0:
        raise HTTPException(status_code=422, detail="prices must be positive")
    return trend_allocation(req.btc_closes, req.eth_closes)
