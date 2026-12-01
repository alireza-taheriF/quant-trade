import math
import sys
from datetime import date, timedelta
from pathlib import Path

import numpy as np
import pytest

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from core import COST, FUNDING_PER_DAY, INITIAL, Day, Row, build_curve, decide, evaluate_gate, settle  # noqa: E402


def _walk(n=400, seed=1):
    rng = np.random.default_rng(seed)
    return list(100 * np.exp(np.cumsum(rng.normal(0, 0.03, n))))


def test_decide_ignores_the_future():
    b, e = _walk(seed=1), _walk(seed=2)
    d = decide(b[:300], e[:300])
    # قیمت‌های بعد از روز ۳۰۰ هر چه باشند، تصمیم روز ۳۰۰ را عوض نمی‌کنند
    b2, e2 = b[:300] + [1e9] * 50, e[:300] + [1e-3] * 50
    assert decide(b2[:300], e2[:300]) == d


def test_decide_needs_enough_history():
    with pytest.raises(ValueError):
        decide([1.0] * 100, [1.0] * 100)


def test_settle_costs_and_drift():
    net, drifted, turnover = settle([0.5, 0.0], [0.0, 0.0], [100, 100], [110, 100])
    assert turnover == pytest.approx(0.5)
    assert net == pytest.approx(0.5 * 0.10 - 0.5 * COST)  # بدون اهرم → بدون فاندینگ
    assert drifted[0] == pytest.approx(0.55 / 1.05)
    # اهرم ۱٫۶ → فقط ۰٫۶ فاندینگ می‌دهد؛ شورت فاندینگ دریافت نمی‌کند
    net2, _, _ = settle([1.0, 0.6], [1.0, 0.6], [100, 100], [100, 100])
    assert net2 == pytest.approx(-0.6 * FUNDING_PER_DAY)
    net3, _, _ = settle([-0.5, -0.5], [-0.5, -0.5], [100, 100], [100, 100])
    assert net3 == 0.0


def test_short_profits_when_price_falls():
    net, _, _ = settle([-0.5, 0.0], [-0.5, 0.0], [100, 100], [90, 100])
    assert net == pytest.approx(0.05)


def test_curve_settles_each_row_with_the_next_rows_price():
    d0 = date(2026, 12, 1)
    rows = [Row(d0 + timedelta(days=i), (0.5, 0.0), (100 + i * 2, 100), False) for i in range(4)]
    days = build_curve(rows)
    assert len(days) == 3  # آخرین ردیف هنوز باز است
    assert days[0].pnl_pct == pytest.approx((0.5 * 0.02 - 0.5 * COST) * 100)
    assert days[1].equity > INITIAL


def test_missing_days_count_as_one_period_with_scaled_funding():
    d0 = date(2026, 12, 1)
    rows = [Row(d0, (1.0, 0.6), (100, 100), False), Row(d0 + timedelta(days=3), (1.0, 0.6), (100, 100), False)]
    days = build_curve(rows)
    assert days[0].pnl_pct / 100 == pytest.approx(-(0.6 * FUNDING_PER_DAY * 3) - 1.6 * COST)


def _mk(pnls, flat=(), back=()):
    out, eq = [], INITIAL
    for i, p in enumerate(pnls):
        eq *= 1 + p / 100
        out.append(Day(date(2026, 12, 1) + timedelta(days=i), p, eq, INITIAL, 0.0 if i in flat else 0.5, i in flat, i in back))
    return out


def test_gate_requires_consecutive_positive_days():
    assert evaluate_gate(_mk([1, 1, -0.1, 1, 1, 1, 1, 1, 1]), 7).status == "COLLECTING"
    g = evaluate_gate(_mk([-1, 1, 1, 1, 1, 1, 1, 1]), 7)
    assert g.status == "READY_FOR_REVIEW" and g.streak == 7
    assert any("تصادفی" in w or "شانس" in w for w in g.warnings)  # کمتر از ۳۰ روز → هشدار


def test_gate_flat_and_backfilled_days_neither_extend_nor_break():
    # روز flat وسط رشته آن را نمی‌شکند ولی به آن هم اضافه نمی‌شود
    g = evaluate_gate(_mk([1, 1, 0, 1, 1, 1], flat={2}), 5)
    assert g.streak == 5 and g.status == "READY_FOR_REVIEW"
    # روزهای عقب‌افتاده اصلاً شمرده نمی‌شوند
    g2 = evaluate_gate(_mk([1, 1, 1, 1, 1, 1, 1], back={0, 1, 2}), 7)
    assert g2.streak == 4 and g2.status == "COLLECTING"


def test_gate_chance_probability():
    g = evaluate_gate(_mk([1] * 10), 7)
    assert g.chance_streak_prob == pytest.approx(1 - (1 - 0.5**7) ** 4, abs=1e-3)
    assert math.isnan(evaluate_gate(_mk([1] * 3), 7).chance_streak_prob)


def test_matches_research_backtest_on_real_history():
    """موتور کاغذی روی ۲۰۲۴ (داده Binance محلی) باید با بک‌تست پژوهشی هم‌خوان باشد؛ فرق فقط فاندینگ
    ثابت در برابر واقعی است."""
    pytest.importorskip("pandas")
    bt = Path(__file__).resolve().parents[2] / "backtest"
    if not (Path(__file__).resolve().parents[2] / "data-pipeline" / "data" / "panel").exists():
        pytest.skip("no local data panel")
    sys.path.insert(0, str(bt))
    from research.daily import backtest, build_daily  # noqa: E402

    dd = build_daily()
    jb, je = dd.symbols.index("BTC"), dd.symbols.index("ETH")
    from engine.trend import trend_weights_history

    w = trend_weights_history(dd.close[:, jb], dd.close[:, je])
    W = np.zeros_like(dd.close)
    W[:, jb], W[:, je] = w[:, 0], w[:, 1]
    ref = backtest(dd, W, "2024-01-01", "2025-01-01")["final"]
    idx = [i for i, d in enumerate(dd.days) if d.year == 2024] + [len([1 for d in dd.days if d.year <= 2024])]
    rows = [Row(dd.days[i].date(), (w[i, 0], w[i, 1]), (dd.exec_px[i, jb], dd.exec_px[i, je])) for i in idx if i < len(dd.days)]
    mine = build_curve(rows)[-1].equity
    assert mine == pytest.approx(ref, rel=0.04), (mine, ref)
