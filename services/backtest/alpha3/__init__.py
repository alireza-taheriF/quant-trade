"""فاز ۳ — بازطراحی آلفا (Meta-Labeling + Triple-Barrier + Purged Walk-Forward، فقط لانگ اسپات)."""
import sys
from pathlib import Path

_ROOT = Path(__file__).resolve().parents[2]
for _p in (_ROOT / "quant-engine", _ROOT / "data-pipeline"):
    if str(_p) not in sys.path:
        sys.path.insert(0, str(_p))
