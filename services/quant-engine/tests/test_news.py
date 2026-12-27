from datetime import datetime, timedelta, timezone

from engine.news import NewsItem, aggregate, classify, score_series
from engine.news_feed import parse_rss

T0 = datetime(2026, 3, 1, 12, tzinfo=timezone.utc)


def item(title, src="coindesk.com", dt=0, summary=""):
    return NewsItem(T0 + timedelta(hours=dt), title, summary, src, f"https://{src}/{abs(hash(title + src))}")


def test_quantum_news_is_bearish_market_wide_and_tilted_to_btc():
    s = classify(item("Quantum computing breakthrough threatens to break Bitcoin encryption"))
    assert s and s.event == "quantum_threat" and s.direction == -1
    assert s.coins["BTC"] > s.coins["ETH"] > 0


def test_quantum_without_crypto_context_is_ignored():
    assert classify(item("Quantum computing startup raises $50M for chip research")) is None


def test_denial_lowers_confidence():
    a = classify(item("Binance hacked, $400M stolen"))
    b = classify(item("Binance denies rumor it was hacked"))
    assert a and b and b.confidence < a.confidence * 0.5


def test_etf_approval_vs_rejection_direction():
    assert classify(item("SEC approves spot Solana ETF")).direction == 1
    assert classify(item("SEC rejects spot Solana ETF, delays decision")).direction == -1


def test_source_credibility():
    a = classify(item("Exchange hacked for $200M in bitcoin", src="reuters.com"))
    b = classify(item("Exchange hacked for $200M in bitcoin", src="random-blog.xyz"))
    assert a.confidence > b.confidence


def test_aggregate_decay_shock_and_corroboration():
    news = [classify(item("Major exchange hacked, $1.2 billion in bitcoin stolen", src=s)) for s in
            ("reuters.com", "coindesk.com", "theblock.co")]
    fresh = aggregate(news, T0 + timedelta(minutes=30))["BTC"]
    old = aggregate(news, T0 + timedelta(hours=48))["BTC"]
    single = aggregate(news[:1], T0 + timedelta(minutes=30))["BTC"]
    assert fresh.score < 0 and fresh.shock and fresh.shock_direction == -1
    assert abs(old.score) < abs(fresh.score) and not old.shock
    assert abs(fresh.score) > abs(single.score)        # تأیید چندمنبعی
    assert len(fresh.top_events) == 1                  # سه گزارش = یک رویداد


def test_future_news_ignored_and_series_point_in_time():
    import pandas as pd
    news = [classify(item("Bitcoin exchange hacked, $500M stolen", dt=5))]
    assert aggregate(news, T0)["BTC"].score == 0
    idx = pd.date_range(T0, periods=40, freq="15min")
    s = score_series(news, idx, "BTC")
    first = s.index[s["news_score"] != 0][0]
    assert first >= T0 + timedelta(hours=5, minutes=5)


def test_parse_rss():
    xml = """<rss><channel><item><title>Bitcoin ETF inflows hit record</title><link>https://www.coindesk.com/a</link>
    <pubDate>Tue, 08 Dec 2026 10:00:00 GMT</pubDate><description>x</description></item></channel></rss>"""
    [n] = parse_rss(xml)
    assert n.source == "www.coindesk.com" and n.time.hour == 10
    assert classify(n).event == "etf_inflow"


def test_watch_alert_crossing_logic():
    from engine.watch_worker import QUIET, alert_state
    snap = {"price": 101.0, "values": {"rsi_14": 72, "sma_50": 2, "sma_200": 1}, "states": {"bollinger": "above_upper", "ichimoku": "in_cloud", "macd": "bullish"}}
    assert alert_state("PRICE_ABOVE", {"price": 100}, snap, None, None) == "on"
    assert alert_state("RSI_ABOVE", {"value": 70}, snap, None, None) == "on"
    assert alert_state("BB_BREAK", {}, snap, None, None) == "above_upper"
    assert alert_state("ICHIMOKU_CROSS", {}, snap, None, None) in QUIET
    assert alert_state("SMA_CROSS", {"fast": 50, "slow": 200}, snap, None, None) == "golden"


def test_future_confirmation_cannot_rewrite_past():
    import pandas as pd
    title = "Quantum computing breakthrough threatens to break Bitcoin encryption"
    a, b = classify(item(title)), classify(item(title, "other.org", 1))
    idx = pd.date_range(T0, periods=120, freq="min")
    old, new = [score_series(x, idx, "BTC") for x in ([a], [a,b])]
    pd.testing.assert_frame_equal(old.iloc[:65], new.iloc[:65])
    assert old.iloc[66,0] != new.iloc[66,0]
