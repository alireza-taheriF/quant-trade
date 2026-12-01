"""دانلود و کش کندل و نرخ فاندینگ از آرشیو عمومی data.binance.vision.

آرشیو ماهانه است، کلید API نمی‌خواهد و محدودیت جغرافیایی API اصلی Binance را ندارد.
هر فایل یک بار دانلود و در data/raw کش می‌شود؛ ماهی که جفت‌ارز هنوز لیست نشده بود
(پاسخ 404) با یک فایل نشانگر خالی کش می‌شود تا دوباره درخواست نشود.
"""
from __future__ import annotations

import io
import time
import zipfile
from concurrent.futures import ThreadPoolExecutor
from dataclasses import dataclass
from pathlib import Path
from typing import Iterable

import httpx
import pandas as pd

BASE = "https://data.binance.vision/data"
DATA_DIR = Path(__file__).resolve().parents[1] / "data"

KLINE_COLS = [
    "open_time", "open", "high", "low", "close", "volume", "close_time",
    "quote_volume", "trades", "taker_buy_base", "taker_buy_quote", "ignore",
]


def months(start: str, end: str) -> list[str]:
    """['2024-01', ..., end] شامل هر دو سر."""
    return [p.strftime("%Y-%m") for p in pd.period_range(start, end, freq="M")]


@dataclass(frozen=True)
class Job:
    url: str
    path: Path


def _fetch(job: Job, client: httpx.Client) -> bool:
    """True اگر داده موجود باشد. 404 با نشانگر .missing کش می‌شود."""
    missing = job.path.with_suffix(".missing")
    if job.path.exists():
        return True
    if missing.exists():
        return False
    job.path.parent.mkdir(parents=True, exist_ok=True)
    for attempt in range(4):
        try:
            r = client.get(job.url)
            if r.status_code == 404:
                missing.touch()
                return False
            r.raise_for_status()
            tmp = job.path.with_suffix(".tmp")
            tmp.write_bytes(r.content)
            tmp.replace(job.path)
            return True
        except (httpx.HTTPError, OSError):
            time.sleep(1.5 * (attempt + 1))
    raise RuntimeError(f"download failed: {job.url}")


def download(jobs: Iterable[Job], workers: int = 16) -> dict[Path, bool]:
    jobs = list(jobs)
    with httpx.Client(timeout=30, follow_redirects=True) as client, ThreadPoolExecutor(workers) as ex:
        results = list(ex.map(lambda j: _fetch(j, client), jobs))
    return {j.path: ok for j, ok in zip(jobs, results)}


def kline_job(pair: str, interval: str, month: str) -> Job:
    name = f"{pair}-{interval}-{month}.zip"
    return Job(f"{BASE}/spot/monthly/klines/{pair}/{interval}/{name}", DATA_DIR / "raw" / "spot" / interval / pair / name)


def funding_job(pair: str, month: str) -> Job:
    name = f"{pair}-fundingRate-{month}.zip"
    return Job(f"{BASE}/futures/um/monthly/fundingRate/{pair}/{name}", DATA_DIR / "raw" / "funding" / pair / name)


def _read_zip_csv(path: Path, header: bool) -> pd.DataFrame:
    with zipfile.ZipFile(path) as z:
        raw = z.read(z.namelist()[0])
    df = pd.read_csv(io.BytesIO(raw), header=0 if header else None)
    return df


def _to_utc(ts: pd.Series) -> pd.Series:
    # Binance از ۲۰۲۵ زمان کندل‌های اسپات را به میکروثانیه می‌نویسد؛ قبل از آن میلی‌ثانیه.
    ts = ts.astype("int64")
    unit_us = ts > 10**14
    out = pd.to_datetime(ts.where(~unit_us, ts // 1000), unit="ms", utc=True)
    return out


def load_klines(pair: str, interval: str, start: str, end: str) -> pd.DataFrame:
    """کندل‌های ماه‌های [start, end] را دانلود (در صورت نیاز) و یک DataFrame مرتب برمی‌گرداند."""
    jobs = [kline_job(pair, interval, m) for m in months(start, end)]
    download(jobs)
    frames = []
    for j in jobs:
        if not j.path.exists():
            continue
        df = _read_zip_csv(j.path, header=False)
        if not str(df.iloc[0, 0]).lstrip("-").isdigit():  # بعضی ماه‌ها سطر سرستون دارند
            df = df.iloc[1:]
        df.columns = KLINE_COLS[: df.shape[1]]
        frames.append(df)
    if not frames:
        return pd.DataFrame(columns=["open", "high", "low", "close", "volume", "quote_volume", "taker_buy_quote"])
    df = pd.concat(frames, ignore_index=True)
    df["time"] = _to_utc(df["open_time"])
    for c in ["open", "high", "low", "close", "volume", "quote_volume", "taker_buy_quote"]:
        df[c] = df[c].astype(float)
    df = df.drop_duplicates("time").set_index("time").sort_index()
    return df[["open", "high", "low", "close", "volume", "quote_volume", "taker_buy_quote"]]


def load_funding(pair: str, start: str, end: str) -> pd.Series:
    """نرخ فاندینگ واقعی هر دوره (معمولاً ۸ ساعته) در زمان محاسبه."""
    jobs = [funding_job(pair, m) for m in months(start, end)]
    download(jobs)
    frames = []
    for j in jobs:
        if j.path.exists():
            frames.append(_read_zip_csv(j.path, header=True))
    if not frames:
        return pd.Series(dtype=float, name="funding")
    df = pd.concat(frames, ignore_index=True)
    s = pd.Series(df["last_funding_rate"].astype(float).values, index=_to_utc(df["calc_time"]), name="funding")
    return s[~s.index.duplicated()].sort_index()
