import sys
from pathlib import Path

import pandas as pd
import pytest

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from pipeline.download_universe import download_one, select_universe  # noqa: E402
from pipeline.ohlcv_store import OhlcvStore  # noqa: E402

H4 = 14_400_000
T0 = 1_577_836_800_000  # 2020-01-01
NOW = T0 + 30 * H4 + H4 // 2  # وسط کندل سی‌ویکم → فقط ۳۰ کندل بسته


class NetworkError(Exception):
    pass


class FakeEx:
    def __init__(self, fail_at_call=None, flaky=0, listed_from=T0):
        self.calls, self.fail_at_call, self.flaky, self.listed_from = 0, fail_at_call, flaky, listed_from

    def fetch_ohlcv(self, sym, tf, since=None, limit=1000):
        self.calls += 1
        if self.flaky:
            self.flaky -= 1
            raise NetworkError("timeout")
        if self.fail_at_call == self.calls:
            raise KeyboardInterrupt
        start = max(since, self.listed_from)
        return [[t, 1.0, 2.0, 0.5, 1.5, 10.0] for t in range(start, start + limit * H4, H4) if t <= NOW][:limit]


def test_resume_after_interruption_without_duplicates(tmp_path):
    st = OhlcvStore(tmp_path, "fake")
    with pytest.raises(KeyboardInterrupt):
        download_one(FakeEx(fail_at_call=3), st, "BTC", "4h", T0, NOW, sleep=lambda s: None, page_limit=10)
    partial = st.read("BTC", "4h")
    assert len(partial) == 20                                    # دو صفحه ذخیره شد
    n = download_one(FakeEx(), st, "BTC", "4h", T0, NOW, sleep=lambda s: None, page_limit=10)
    df = st.read("BTC", "4h")
    assert n == 10 and len(df) == 30 and df.index.is_unique      # فقط باقی‌مانده، بدون تکرار
    assert df.index[-1].value // 1_000_000 + H4 <= NOW           # کندل جاری نیست
    assert df.quote_volume.iloc[0] == pytest.approx(15.0)


def test_retries_then_succeeds(tmp_path):
    waits = []
    n = download_one(FakeEx(flaky=2), OhlcvStore(tmp_path, "fake"), "ETH", "4h", T0, NOW, sleep=waits.append, page_limit=50)
    assert n == 30 and waits == [1.0, 2.0]


def test_skips_ahead_to_listing_date(tmp_path):
    st = OhlcvStore(tmp_path, "fake")
    n = download_one(FakeEx(listed_from=T0 + 20 * H4), st, "NEW", "4h", T0, NOW, sleep=lambda s: None, page_limit=1000)
    assert n == 10 and st.read("NEW", "4h").index[0].value // 1_000_000 == T0 + 20 * H4


def test_manifest_records_missing_and_files(tmp_path):
    st = OhlcvStore(tmp_path, "fake")
    download_one(FakeEx(), st, "BTC", "4h", T0, NOW, sleep=lambda s: None)
    st.update_manifest("BTC", "4h", source="fake")
    st.update_manifest("LUNA", "4h", source="fake", missing_reason="not listed")
    m = st.manifest()
    assert m["files"]["4h/BTC"]["rows"] == 30 and "4h/LUNA" in m["missing"]
    assert st.symbols("4h") == ["BTC"]


def test_select_universe_excludes_stables_wrapped_and_unlisted():
    class CG:
        def category_ids(self):
            return {"Stablecoins": "stablecoins"}

        def markets(self, per_page=250, page=1, category=None):
            if category == "stablecoins":
                return [{"symbol": "usdt"}]
            return [{"symbol": s} for s in ["btc", "usdt", "eth", "wbtc", "zzz", "sol"]]

    class Ex:
        def load_markets(self):
            return {"BTC/USDT": {}, "ETH/USDT": {}, "WBTC/USDT": {}, "SOL/USDT": {"active": False}, "USDT/USDT": {}}

    assert select_universe(Ex(), top=10, cg=CG(), denylist={"WBTC": "WRAPPED_OR_STAKED"}) == ["BTC", "ETH"]
