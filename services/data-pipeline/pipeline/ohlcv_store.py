"""مخزن Parquet کندل‌ها — قالب مشترک دانلودر، آرشیو و پایپ‌لاین فاز ۳.

ساختار پوشه:

    <root>/<exchange>/<timeframe>/<BASE>.parquet      مثلاً data/ohlcv/binance/4h/BTC.parquet
    <root>/<exchange>/manifest.json                   وضعیت هر فایل (ردیف، اول، آخر، منبع، کمبودها)

هر فایل: ایندکس open_time (UTC) و ستون‌های open, high, low, close, volume, quote_volume (float64).
فقط کندل‌های بسته‌شده نوشته می‌شوند. نوشتن اتمیک است (فایل موقت + rename)، پس قطع شدن دانلود
فایل خراب نمی‌گذارد و دانلود از آخرین کندل ذخیره‌شده ادامه می‌یابد.

پایپ‌لاین فاز ۳ فقط `OhlcvStore(root, exchange).symbols(tf)` و `.read(sym, tf)` را صدا می‌زند؛
پس اضافه شدن فایل‌های ۱۰۰ ارز به همین پوشه بدون تغییر کد کار می‌کند.
"""
from __future__ import annotations

import json
import os
from datetime import datetime, timezone
from pathlib import Path

import pandas as pd

COLUMNS = ["open", "high", "low", "close", "volume", "quote_volume"]


class OhlcvStore:
    def __init__(self, root: str | Path, exchange: str):
        self.root = Path(root)
        self.exchange = exchange
        self.base = self.root / exchange

    def path(self, base: str, tf: str) -> Path:
        return self.base / tf / f"{base.upper()}.parquet"

    def symbols(self, tf: str) -> list[str]:
        d = self.base / tf
        return sorted(p.stem for p in d.glob("*.parquet")) if d.exists() else []

    def read(self, base: str, tf: str) -> pd.DataFrame:
        p = self.path(base, tf)
        if not p.exists():
            return pd.DataFrame(columns=COLUMNS, index=pd.DatetimeIndex([], tz="UTC", name="open_time"))
        df = pd.read_parquet(p)
        df.index = pd.DatetimeIndex(df.index, tz="UTC") if df.index.tz is None else df.index
        df.index.name = "open_time"
        return df[COLUMNS].astype(float).sort_index()

    def last_open_ms(self, base: str, tf: str) -> int | None:
        p = self.path(base, tf)
        if not p.exists():
            return None
        idx = pd.read_parquet(p, columns=["close"]).index
        return int(idx.max().value // 1_000_000) if len(idx) else None

    def append(self, base: str, tf: str, new: pd.DataFrame) -> int:
        """ادغام با فایل موجود (بدون تکرار)، نوشتن اتمیک. خروجی: تعداد کل ردیف‌ها."""
        if new.empty:
            return len(self.read(base, tf))
        new = new[COLUMNS].astype(float)
        new.index.name = "open_time"
        old = self.read(base, tf)
        out = pd.concat([old, new]) if len(old) else new
        out = out[~out.index.duplicated(keep="last")].sort_index()
        p = self.path(base, tf)
        p.parent.mkdir(parents=True, exist_ok=True)
        tmp = p.with_suffix(".parquet.tmp")
        out.to_parquet(tmp)
        os.replace(tmp, p)
        return len(out)

    # ── manifest ──
    def manifest(self) -> dict:
        p = self.base / "manifest.json"
        return json.loads(p.read_text()) if p.exists() else {"exchange": self.exchange, "files": {}, "missing": {}}

    def update_manifest(self, base: str, tf: str, *, source: str, missing_reason: str | None = None) -> None:
        m = self.manifest()
        key = f"{tf}/{base.upper()}"
        now = datetime.now(timezone.utc).isoformat(timespec="seconds")
        if missing_reason:
            m["missing"][key] = {"reason": missing_reason, "checked_at": now}
        else:
            df = self.read(base, tf)
            m["files"][key] = {"rows": len(df), "first": str(df.index.min()) if len(df) else None,
                               "last": str(df.index.max()) if len(df) else None, "source": source, "updated_at": now}
            m["missing"].pop(key, None)
        self.base.mkdir(parents=True, exist_ok=True)
        tmp = self.base / "manifest.json.tmp"
        tmp.write_text(json.dumps(m, indent=1, ensure_ascii=False))
        os.replace(tmp, self.base / "manifest.json")
