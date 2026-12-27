"""رصد و وزن‌دهی اخبار کریپتو.

هر خبر (عنوان + خلاصه) این مراحل را طی می‌کند:

1. **دسته‌بندی رویداد**: با الگوهای کلمه‌ای (انگلیسی و فارسی) در یکی از دسته‌های EVENTS
   می‌افتد؛ هر دسته جهت پیش‌فرض (+ صعودی، − نزولی)، شدت (۰ تا ۱) و نیمه‌عمر اثر دارد.
   مثال: «تهدید کوانتومی» نزولی، شدت ۰٫۸۵، نیمه‌عمر ۴۸ ساعت؛ «هک صرافی» نزولی، شدت ۰٫۸.
2. **تعدیل‌کننده‌ها**: تکذیب/شایعه/«no evidence» اعتماد را کم می‌کند؛ کلمات تشدیدکننده
   (record، biggest، billions) شدت را زیاد می‌کنند؛ نفی جهت را برمی‌گرداند
   («SEC rejects ETF» نزولی ولی «SEC approves ETF» صعودی).
3. **ارتباط با کوین**: نام و نماد کوین‌ها جست‌وجو می‌شود. خبر کلی بازار (فدرال رزرو، کوانتوم،
   تعرفه) روی همه کوین‌ها با ضریب بتا اعمال می‌شود؛ خبر مخصوص یک کوین روی همان کوین با وزن کامل.
4. **اعتبار منبع**: منابع اصلی (Reuters، Bloomberg، CoinDesk …) وزن بیشتر، سایت‌های بازنشر کمتر.
5. **تأیید چندمنبعی**: اگر چند منبع مستقل یک رویداد را در ۶ ساعت گزارش کنند، اعتماد بالا می‌رود
   (با بازده نزولی: ۱ − e^(−n/2)).
6. **افت زمانی**: اثر هر خبر با نیمه‌عمر دسته‌اش نمایی کم می‌شود.

خروجی برای هر کوین در هر لحظه:
- `score` در بازه [−1, +1]: فشار خبری خالص
- `shock`: True اگر یک خبر پرشدت تازه (شدت ≥ ۰٫۷ در ۲ ساعت اخیر) وجود داشته باشد. در شوک،
  ربات پوزیشن جدید خلاف جهت خبر باز نمی‌کند و حجم را نصف می‌کند.

وزن‌های پیش‌فرض قضاوتی‌اند؛ `calibrate_from_events` آن‌ها را با واکنش واقعی قیمت در داده
توسعه (قبل از دوره آزمون) تنظیم می‌کند. هوک `llm_classifier` برای خبرهای مبهم اختیاری است.
"""
from __future__ import annotations

import math
import re
from dataclasses import dataclass, field
from datetime import datetime, timedelta, timezone
from typing import Callable, Iterable

# ---------------- دسته‌های رویداد ----------------
# (جهت، شدت، نیمه‌عمر به ساعت، کل‌بازار؟، الگوها)


@dataclass(frozen=True)
class Event:
    key: str
    direction: int
    severity: float
    half_life_h: float
    market_wide: bool
    patterns: tuple[str, ...]
    label_fa: str


EVENTS: tuple[Event, ...] = (
    Event("quantum_threat", -1, 0.85, 48, True, (
        r"quantum (comput\w*|attack|threat|break|risk|resistant|safe|proof)", r"post[- ]quantum",
        r"shor'?s algorithm", r"qubit", r"break(s|ing)? (ecdsa|sha-?256|bitcoin encryption)", r"کوانتوم"),
        "تهدید کوانتومی"),
    Event("exchange_hack", -1, 0.80, 24, True, (
        r"\b(hack(ed|er|s)?|exploit(ed)?|breach(ed)?|drain(ed)?|stolen|heist)\b", r"هک", r"سرقت"),
        "هک / سرقت"),
    Event("insolvency", -1, 0.90, 72, True, (
        r"\b(bankrupt\w*|insolven\w*|halts? withdrawals|freez\w* withdrawals|chapter 11|collapse[sd]?)\b",
        r"ورشکست", r"توقف برداشت"), "ورشکستگی / توقف برداشت"),
    Event("stablecoin_depeg", -1, 0.85, 24, True, (r"\bde-?peg\w*\b", r"loses? (its )?peg", r"دی‌پگ"),
          "جداشدن استیبل‌کوین از دلار"),
    Event("regulation_crackdown", -1, 0.60, 36, True, (
        r"\b(ban(s|ned)?|crackdown|sues?|lawsuit|charges?|indict\w*|subpoena|enforcement action|wells notice)\b",
        r"ممنوع", r"شکایت"), "سخت‌گیری قانونی"),
    Event("regulation_positive", +1, 0.50, 36, True, (
        r"\b(clarity act|genius act|market structure bill|legaliz\w*|regulatory clarity|strategic (bitcoin )?reserve|"
        r"drops? (lawsuit|case)|dismiss(es|ed)? (lawsuit|case))\b", r"ذخیره استراتژیک"), "قانون‌گذاری مثبت"),
    Event("etf_approval", +1, 0.75, 48, False, (r"etf (approv\w*|launch\w*|go(es)? live|green ?light)",
                                                r"approv\w* .{0,30}etf", r"تأیید ای‌تی‌اف"), "تأیید / راه‌اندازی ETF"),
    Event("etf_rejection", -1, 0.55, 24, False, (r"(reject\w*|den(y|ies|ied)|delay\w*|postpone\w*) .{0,30}etf",
                                                 r"etf .{0,20}(reject\w*|delay\w*)"), "رد / تعویق ETF"),
    Event("etf_inflow", +1, 0.35, 24, False, (r"etf\w* .{0,40}inflow", r"inflows? .{0,30}etf"), "ورود پول به ETF"),
    Event("etf_outflow", -1, 0.35, 24, False, (r"etf\w* .{0,40}outflow", r"outflows? .{0,30}etf"), "خروج پول از ETF"),
    Event("institutional_buy", +1, 0.45, 48, False, (
        r"\b(buys?|bought|acquir\w*|adds?|purchas\w*) .{0,40}\b(btc|bitcoin|eth|ether|sol)\b",
        r"treasury (strategy|reserve)", r"microstrategy|\bstrategy inc\b|saylor"), "خرید نهادی / خزانه شرکتی"),
    Event("listing", +1, 0.55, 24, False, (r"\b(lists?|listing|to list|will list)\b .{0,40}(binance|coinbase|upbit|robinhood|okx|bybit)",
                                           r"(binance|coinbase|upbit|robinhood) .{0,30}\b(lists?|listing|adds?)\b", r"لیست شد"),
          "لیست شدن در صرافی بزرگ"),
    Event("delisting", -1, 0.65, 24, False, (r"\bdelist\w*\b", r"حذف از صرافی"), "حذف از صرافی"),
    Event("fed_hawkish", -1, 0.55, 24, True, (
        r"\b(rate hike|hikes? rates|hawkish|higher for longer|hot(ter)? (cpi|inflation)|inflation (surges?|jumps?|accelerat\w*))\b",
        r"افزایش نرخ بهره"), "فدرال رزرو انقباضی / تورم داغ"),
    Event("fed_dovish", +1, 0.50, 24, True, (
        r"\b(rate cut|cuts? rates|dovish|quantitative easing|cool(er|ing)? (cpi|inflation)|inflation (eases?|cools?|slows?))\b",
        r"کاهش نرخ بهره"), "فدرال رزرو انبساطی / تورم سرد"),
    Event("geopolitical_risk", -1, 0.55, 24, True, (
        r"\b(tariff\w*|trade war|sanction\w*|missile|airstrike|invasion|war (escalat\w*|breaks out))\b",
        r"تعرفه", r"جنگ", r"تحریم"), "ریسک ژئوپلیتیک / تعرفه"),
    Event("liquidation_cascade", -1, 0.60, 6, True, (r"liquidat\w* .{0,30}(billion|\$\d)", r"\b(mass|massive|record) liquidat\w*",
                                                    r"لیکوئید"), "موج لیکوئید"),
    Event("network_outage", -1, 0.60, 12, False, (r"\b(outage|halted|network (halt|down|stall)|stops? producing blocks|chain halt)\b",
                                                  r"قطعی شبکه"), "قطعی شبکه"),
    Event("token_unlock", -1, 0.35, 48, False, (r"token unlock", r"\bunlock(s|ing)? .{0,30}(tokens?|supply|worth)", r"آنلاک"),
          "آنلاک توکن"),
    Event("upgrade_partnership", +1, 0.30, 24, False, (
        r"\b(mainnet|upgrade|hard ?fork|partnership|partners with|integrat\w* with|adopt\w*)\b", r"همکاری", r"ارتقا"),
        "ارتقای شبکه / همکاری"),
    Event("whale_dump", -1, 0.30, 6, False, (r"whale\w* .{0,30}(sell|dump|deposit\w* .{0,15}exchange|moves? .{0,20}to (binance|coinbase))",
                                             r"(dormant|satoshi[- ]era) .{0,30}(wallet|btc).{0,30}(move|wake|transfer)"), "فروش نهنگ"),
    Event("price_rally", +1, 0.20, 4, False, (r"\b(surges?|soars?|rall(y|ies)|jumps?|all[- ]time high|\bath\b|breaks? above)\b",), "رالی قیمت"),
    Event("price_crash", -1, 0.25, 4, False, (r"\b(plunges?|crash(es|ed)?|tumbles?|sinks?|slumps?|plummets?|breaks? below)\b",), "ریزش قیمت"),
)
EVENT_BY_KEY = {e.key: e for e in EVENTS}
CRYPTO_CONTEXT = r"\b(bitcoin|btc|crypto\w*|blockchain|ethereum|satoshi|wallet|private keys?|ecdsa|stablecoin|tokens?|defi|binance|coinbase|kraken|bybit|okx|bitget|upbit|coinex|tether|usdt|usdc|solana|xrp)\b|کریپتو|بیت‌کوین|رمزارز"
# این دسته‌ها کلمات عمومی دارند و فقط وقتی خبر درباره کریپتو باشد حساب می‌شوند
REQUIRES_CRYPTO_CONTEXT = {"quantum_threat", "exchange_hack", "insolvency", "regulation_crackdown", "geopolitical_risk",
                           "network_outage", "upgrade_partnership", "fed_hawkish", "fed_dovish"}

NEGATORS = r"\b(not|no|won'?t|doesn'?t|isn'?t|deny|denies|denied|refutes?|fake|false|hoax|rumou?r|unconfirmed|no evidence|debunk\w*)\b|تکذیب|شایعه"
INTENSIFIERS = r"\b(record|biggest|largest|historic|massive|billions?|unprecedented|emergency|urgent|breaking)\b|فوری|بی‌سابقه"
# رویدادهایی که «approve/reject» در آن‌ها جهت را عوض می‌کند در خود الگو جدا شده‌اند؛ نفی فقط اعتماد را کم می‌کند.

SOURCE_WEIGHT = {
    "reuters.com": 1.0, "bloomberg.com": 1.0, "wsj.com": 0.95, "ft.com": 0.95, "cnbc.com": 0.9, "apnews.com": 0.9,
    "coindesk.com": 0.9, "theblock.co": 0.9, "cointelegraph.com": 0.8, "decrypt.co": 0.8, "blockworks.co": 0.85,
    "bitcoinmagazine.com": 0.75, "forbes.com": 0.7, "finance.yahoo.com": 0.7, "businessinsider.com": 0.65,
    "sec.gov": 1.0, "federalreserve.gov": 1.0, "binance.com": 0.9, "coinbase.com": 0.9,
}
DEFAULT_SOURCE_WEIGHT = 0.45

COINS = {
    "BTC": ("bitcoin", "btc", "بیت‌کوین", "بیتکوین"),
    "ETH": ("ethereum", "ether", "eth", "اتریوم"),
    "SOL": ("solana", "sol", "سولانا"),
    "XRP": ("xrp", "ripple", "ریپل"),
    "BNB": ("bnb", "binance coin", "بی‌ان‌بی"),
    "ADA": ("cardano", "ada", "کاردانو"),
    "DOGE": ("dogecoin", "doge", "دوج"),
    "AVAX": ("avalanche", "avax", "آوالانچ"),
    "LINK": ("chainlink", "link token", "چین‌لینک"),
    "DOT": ("polkadot", "dot token", "پولکادات"),
}
# ضریب انتقال خبر کلی بازار به هر کوین (بتا تقریبی به BTC)
MARKET_BETA = {"BTC": 1.0, "ETH": 1.1, "SOL": 1.3, "XRP": 1.1, "BNB": 0.8, "ADA": 1.2, "DOGE": 1.3, "AVAX": 1.3, "LINK": 1.2, "DOT": 1.2}
# تهدید کوانتومی بیشتر به زنجیره‌های ECDSA قدیمی و آدرس‌های افشاشده BTC مربوط است
EVENT_COIN_TILT = {"quantum_threat": {"BTC": 1.2}}


@dataclass
class NewsItem:
    time: datetime              # زمان انتشار (UTC)
    title: str
    summary: str = ""
    source: str = ""            # دامنه
    url: str = ""


@dataclass
class ScoredNews:
    item: NewsItem
    event: str
    direction: int
    severity: float
    confidence: float
    coins: dict[str, float] = field(default_factory=dict)   # کوین → ضریب ارتباط

    @property
    def impact(self) -> float:
        return self.direction * self.severity * self.confidence


def _source_weight(src: str) -> float:
    src = src.lower().removeprefix("www.")
    for dom, w in SOURCE_WEIGHT.items():
        if src == dom or src.endswith("." + dom):
            return w
    return DEFAULT_SOURCE_WEIGHT


def _coins_in(text: str) -> set[str]:
    found = set()
    for sym, names in COINS.items():
        for n in names:
            if re.search(rf"(?<![\w$]){re.escape(n)}(?![\w])", text, re.I):
                found.add(sym)
                break
        if re.search(rf"\${sym}\b", text):
            found.add(sym)
    return found


_COMPILED = [(e, [re.compile(p, re.I) for p in e.patterns]) for e in EVENTS]


def classify(item: NewsItem, events_override: dict[str, Event] | None = None,
             llm_classifier: Callable[[NewsItem], tuple[str, float] | None] | None = None) -> ScoredNews | None:
    """خبر را به پرشدت‌ترین دسته منطبق نسبت می‌دهد. None یعنی خبر بی‌اثر."""
    text = f"{item.title}. {item.summary}"
    title = item.title
    best: tuple[float, Event] | None = None
    for ev, pats in _COMPILED:
        ev = (events_override or {}).get(ev.key, ev)
        # رویداد باید در تیتر باشد؛ خلاصه فقط برای تشخیص کوین و تکذیب خوانده می‌شود.
        if not any(p.search(title) for p in pats):
            continue
        if ev.key in REQUIRES_CRYPTO_CONTEXT and not re.search(CRYPTO_CONTEXT, text, re.I):
            continue
        rank = ev.severity
        if best is None or rank > best[0]:
            best = (rank, ev)
    if best is None and llm_classifier is not None:
        res = llm_classifier(item)
        if res and res[0] in EVENT_BY_KEY:
            best = (res[1], (events_override or {}).get(res[0], EVENT_BY_KEY[res[0]]))
    if best is None:
        return None
    rank, ev = best
    conf = _source_weight(item.source)
    if re.search(NEGATORS, text, re.I):
        conf *= 0.35
    sev = min(1.0, ev.severity * (1.25 if re.search(INTENSIFIERS, text, re.I) else 1.0))
    mentioned = _coins_in(text)
    coins: dict[str, float] = {}
    if ev.market_wide or not mentioned:
        if ev.market_wide or "crypto" in text.lower() or "کریپتو" in text:
            coins = {c: MARKET_BETA[c] * 0.6 for c in COINS}
    for c in mentioned:
        coins[c] = 1.0
    for c, tilt in EVENT_COIN_TILT.get(ev.key, {}).items():
        if c in coins:
            coins[c] *= tilt
    if not coins:
        return None
    return ScoredNews(item, ev.key, ev.direction, sev, conf, coins)


def _norm_title(t: str) -> frozenset[str]:
    return frozenset(w for w in re.findall(r"[a-z0-9؀-ۿ]{4,}", t.lower()))


def cluster(scored: list[ScoredNews], window_h: float = 6) -> list[list[ScoredNews]]:
    """خبرهای هم‌دسته و مشابه (Jaccard ≥ 0.35) در یک پنجره زمانی، یک رویداد حساب می‌شوند."""
    scored = sorted(scored, key=lambda s: s.item.time)
    groups: list[list[ScoredNews]] = []
    for s in scored:
        words = _norm_title(s.item.title)
        placed = False
        for g in reversed(groups[-200:]):
            head = g[0]
            if s.item.time - head.item.time > timedelta(hours=window_h):
                continue
            if head.event != s.event:
                continue
            hw = _norm_title(head.item.title)
            j = len(words & hw) / max(1, len(words | hw))
            if j >= 0.35 or (set(head.coins) == set(s.coins) and head.event in ("quantum_threat", "exchange_hack", "insolvency")):
                g.append(s)
                placed = True
                break
        if not placed:
            groups.append([s])
    return groups


def load_calibration() -> dict[str, float]:
    """ضریب جهت هر دسته از news_calibration.json (کالیبره‌شده روی داده توسعه)."""
    import json
    from pathlib import Path

    p = Path(__file__).with_name("news_calibration.json")
    try:
        return {k: float(v["direction_weight"]) for k, v in json.loads(p.read_text())["events"].items()}
    except (OSError, KeyError, ValueError):
        return {}


@dataclass
class CoinNewsState:
    score: float            # [−1, +1] — فشار خبری با وزن‌های پیش‌فرض (برای نمایش به کاربر)
    trade_score: float      # [−1, +1] — فقط دسته‌هایی که اثر جهتشان در داده تأیید شد (برای تصمیم ربات)
    shock: bool
    shock_direction: int
    top_events: list[dict]


def aggregate(scored: Iterable[ScoredNews], now: datetime, coins: Iterable[str] = COINS,
              events_override: dict[str, Event] | None = None, shock_window_h: float = 2,
              shock_severity: float = 0.7) -> dict[str, CoinNewsState]:
    """فشار خبری هر کوین در لحظه now، فقط از خبرهای منتشرشده تا now."""
    evs = events_override or {}
    dw = load_calibration()
    groups = cluster([s for s in scored if s.item.time <= now])
    raw = {c: 0.0 for c in coins}
    trade = {c: 0.0 for c in coins}
    shock = {c: (0.0, 0) for c in coins}
    tops: dict[str, list] = {c: [] for c in coins}
    for g in groups:
        head = max(g, key=lambda s: s.confidence)
        n_src = len({s.item.source for s in g}) or 1
        corroboration = 1 - math.exp(-n_src / 2)
        ev = evs.get(head.event, EVENT_BY_KEY[head.event])
        age_h = (now - g[0].item.time).total_seconds() / 3600
        decay = 0.5 ** (age_h / ev.half_life_h)
        if decay < 0.02:
            continue
        conf = min(1.0, head.confidence * (0.6 + 0.8 * corroboration))
        base = ev.direction * head.severity * conf * decay
        for c, rel in head.coins.items():
            if c not in raw:
                continue
            raw[c] += base * rel
            trade[c] += base * rel * dw.get(head.event, 0.0)
            tops[c].append({"event": head.event, "label": ev.label_fa, "title": head.item.title,
                            "time": g[0].item.time.isoformat(), "sources": n_src, "impact": round(base * rel, 3)})
            if age_h <= shock_window_h and head.severity * conf >= shock_severity * 0.6 and head.severity >= shock_severity:
                if abs(base * rel) > abs(shock[c][0]):
                    shock[c] = (base * rel, ev.direction)
    out = {}
    for c in raw:
        tops[c].sort(key=lambda d: -abs(d["impact"]))
        out[c] = CoinNewsState(score=math.tanh(raw[c]), trade_score=math.tanh(trade[c]), shock=shock[c][1] != 0, shock_direction=shock[c][1],
                               top_events=tops[c][:5])
    return out


def score_series(scored: list[ScoredNews], index, coin: str, events_override: dict[str, Event] | None = None,
                 lag: timedelta = timedelta(minutes=5)):
    """سری زمانی امتیاز خبری یک کوین روی ایندکس کندل‌ها (برای بک‌تست). در کندلی که در t بسته
    می‌شود فقط خبرهایی که تا t − lag منتشر شده‌اند حساب می‌شوند."""
    import numpy as np
    import pandas as pd

    evs = events_override or {}
    groups = cluster([s for s in scored if coin in s.coins])
    times = pd.DatetimeIndex(index)
    out = np.zeros(len(times))
    shock = np.zeros(len(times))
    tsec = (times - pd.Timestamp(0, tz="UTC")).total_seconds().to_numpy()  # مستقل از واحد زمانی pandas
    for g in groups:
        # Recompute only from the prefix visible at each arrival.
        t0 = (pd.Timestamp(g[0].item.time) + lag).timestamp()
        for k, item in enumerate(g):
            known = g[:k + 1]
            head = max(known, key=lambda s: s.confidence)
            ev = evs.get(head.event, EVENT_BY_KEY[head.event])
            sources = len({s.item.source for s in known})
            conf = min(1., head.confidence * (0.6 + 0.8 * (1 - math.exp(-sources / 2))))
            amp = ev.direction * head.severity * conf * head.coins[coin]
            start = (pd.Timestamp(item.item.time) + lag).timestamp()
            end = t0 + ev.half_life_h * 3600 * 6
            if k + 1 < len(g):
                end = min(end, (pd.Timestamp(g[k+1].item.time) + lag).timestamp())
            i, j = np.searchsorted(tsec, [start, end])
            out[i:j] += amp * 0.5 ** ((tsec[i:j] - t0) / 3600 / ev.half_life_h)
            if head.severity >= 0.7:
                j = min(j, np.searchsorted(tsec, t0 + 7200))
                shock[i:j] = np.where(abs(amp) > np.abs(shock[i:j]), amp, shock[i:j])
    return pd.DataFrame({"news_score": np.tanh(out), "news_shock": np.sign(shock)}, index=index)
