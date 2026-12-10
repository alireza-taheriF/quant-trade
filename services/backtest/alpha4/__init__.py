"""فاز ۴ — مومنتوم مقطعی اسپات (Cross-Sectional Momentum Rotation) روی کندل روزانه، بدون مدل."""
import sys
from pathlib import Path

_ROOT = Path(__file__).resolve().parents[2]
for _p in (_ROOT / "quant-engine", _ROOT / "data-pipeline", _ROOT / "backtest"):
    if str(_p) not in sys.path:
        sys.path.insert(0, str(_p))
