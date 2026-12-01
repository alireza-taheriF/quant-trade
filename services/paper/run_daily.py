"""اجرای روزانه معامله کاغذی (هر روز بعد از 04:15 UTC).

  python services/paper/run_daily.py            # اجرای معمول
  python services/paper/run_daily.py --dry-run  # بدون نوشتن

مراحل: ۱) قیمت‌های 00:00 و 04:00 از CoinGecko ۲) تصمیم امروز با ربات روند ۳) افزودن به دفتر
۴) بازسازی منحنی و ارزیابی شرط ۵) نوشتن status.json و STATUS.md و نسخه وب.
هیچ سفارشی به هیچ صرافی فرستاده نمی‌شود؛ پول واقعی فقط با تصمیم انسان.
"""
from __future__ import annotations

import argparse
import csv
import json
import sys
import time
import urllib.request
from datetime import date, datetime, timedelta, timezone
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
from core import INITIAL, MIN_HISTORY, Day, Row, build_curve, daterange, decide, evaluate_gate  # noqa: E402

DATA = HERE / "data"
PRICES = DATA / "prices.csv"
LEDGER = DATA / "ledger.csv"
WEB_JSON = HERE.parents[1] / "apps" / "web" / "lib" / "paper-status.json"
COINS = {"btc": "bitcoin", "eth": "ethereum"}
GATE_DAYS = 7
EXEC_WAIT_MIN = 15  # بعد از 04:00 چند دقیقه صبر کنیم تا نقطه ساعتی ساخته شود


def get_json(url: str, tries: int = 5):
    for i in range(tries):
        try:
            req = urllib.request.Request(url, headers={"accept": "application/json", "user-agent": "quant-paper/1.0"})
            with urllib.request.urlopen(req, timeout=30) as r:
                return json.loads(r.read())
        except Exception as e:  # noqa: BLE001
            if i == tries - 1:
                raise RuntimeError(f"fetch failed: {url}: {e}") from e
            time.sleep(8 * (i + 1))


def cg(coin: str, days: int, daily: bool = False) -> list[tuple[int, float]]:
    q = f"https://api.coingecko.com/api/v3/coins/{coin}/market_chart?vs_currency=usd&days={days}" + ("&interval=daily" if daily else "")
    return [(int(t), float(p)) for t, p in get_json(q)["prices"]]


def nearest(series: list[tuple[int, float]], ts: datetime, tol_min: int = 40) -> float | None:
    target = ts.timestamp() * 1000
    t, p = min(series, key=lambda x: abs(x[0] - target))
    return p if abs(t - target) <= tol_min * 60_000 else None


def read_csv(path: Path) -> list[dict]:
    if not path.exists():
        return []
    with path.open(newline="", encoding="utf-8") as f:
        return list(csv.DictReader(f))


def write_csv(path: Path, rows: list[dict], cols: list[str]) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    tmp = path.with_suffix(".tmp")
    with tmp.open("w", newline="", encoding="utf-8") as f:
        w = csv.DictWriter(f, fieldnames=cols)
        w.writeheader()
        w.writerows(rows)
    tmp.replace(path)


PCOLS = ["date", "btc_00", "eth_00", "btc_04", "eth_04"]
LCOLS = ["date", "btc_w", "eth_w", "btc_signal", "eth_signal", "vol_scale", "btc_exec", "eth_exec", "recorded_at", "backfilled"]


def update_prices(now: datetime) -> list[dict]:
    rows = {r["date"]: r for r in read_csv(PRICES)}
    today = now.date()
    need_boot = len([d for d in rows if rows[d]["btc_00"]]) < MIN_HISTORY + 10
    hourly = {k: cg(c, 30) for k, c in COINS.items()}
    time.sleep(3)
    if need_boot:
        daily = {k: cg(c, 365, daily=True) for k, c in COINS.items()}
        for k in COINS:
            for t, p in daily[k]:
                dt = datetime.fromtimestamp(t / 1000, timezone.utc)
                if dt.hour == 0 and dt.minute < 5 and dt.date() < today:  # فقط نقطه‌های واقعی 00:00
                    rows.setdefault(dt.date().isoformat(), {"date": dt.date().isoformat()})[f"{k}_00"] = f"{p:.4f}"
    start = max(date.fromisoformat(min(rows)) if rows else today - timedelta(days=29), today - timedelta(days=28))
    for d in daterange(start, today):
        r = rows.setdefault(d.isoformat(), {"date": d.isoformat()})
        t00 = datetime(d.year, d.month, d.day, tzinfo=timezone.utc)
        t04 = t00 + timedelta(hours=4)
        for k in COINS:
            if not r.get(f"{k}_00"):
                p = nearest(hourly[k], t00)
                if p:
                    r[f"{k}_00"] = f"{p:.4f}"
            if not r.get(f"{k}_04") and now >= t04 + timedelta(minutes=EXEC_WAIT_MIN):
                p = nearest(hourly[k], t04)
                if p:
                    r[f"{k}_04"] = f"{p:.4f}"
    out = [{c: rows[d].get(c, "") for c in PCOLS} for d in sorted(rows)]
    return out


def sanity(prices: list[dict]) -> None:
    last = {}
    for r in prices:
        for k in COINS:
            v = r.get(f"{k}_00")
            if not v:
                continue
            v = float(v)
            if v <= 0:
                raise RuntimeError(f"non-positive price {r['date']} {k}")
            if k in last and abs(v / last[k] - 1) > 0.4:
                raise RuntimeError(f"suspicious 1-day jump {r['date']} {k}: {last[k]} -> {v}")
            last[k] = v


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--dry-run", action="store_true")
    ap.add_argument("--now", help="فقط برای آزمون: زمان UTC به ISO")
    a = ap.parse_args()
    now = datetime.fromisoformat(a.now).replace(tzinfo=timezone.utc) if a.now else datetime.now(timezone.utc)
    today = now.date()

    prices = update_prices(now)
    sanity(prices)
    by = {r["date"]: r for r in prices}
    ledger = read_csv(LEDGER)
    have = {r["date"] for r in ledger}

    # ── تصمیم‌های ثبت‌نشده تا امروز (روزهای عقب‌افتاده backfilled علامت می‌خورند و در شرط حساب نمی‌شوند)
    notes: list[str] = []
    first = date.fromisoformat(min(have)) if have else today
    for d in daterange(first, today):
        ds = d.isoformat()
        r = by.get(ds)
        if ds in have or not r or not r["btc_04"] or not r["eth_04"] or not r["btc_00"] or not r["eth_00"]:
            continue
        hist = [x for x in prices if x["date"] <= ds and x["btc_00"] and x["eth_00"]]
        try:
            dec = decide([float(x["btc_00"]) for x in hist], [float(x["eth_00"]) for x in hist])
        except ValueError as e:
            notes.append(f"{ds}: {e}")
            continue
        late = d < today
        ledger.append({"date": ds, "btc_w": dec.btc_w, "eth_w": dec.eth_w, "btc_signal": dec.btc_signal, "eth_signal": dec.eth_signal,
                       "vol_scale": dec.vol_scale, "btc_exec": r["btc_04"], "eth_exec": r["eth_04"],
                       "recorded_at": now.strftime("%Y-%m-%dT%H:%M:%SZ"), "backfilled": int(late)})
        have.add(ds)
        notes.append(f"{ds}: وزن‌ها ثبت شد" + (" (عقب‌افتاده؛ در شرط حساب نمی‌شود)" if late else ""))
    ledger.sort(key=lambda r: r["date"])

    rows = [Row(date.fromisoformat(r["date"]), (float(r["btc_w"]), float(r["eth_w"])), (float(r["btc_exec"]), float(r["eth_exec"])),
                bool(int(r["backfilled"]))) for r in ledger]
    days = build_curve(rows)
    gate = evaluate_gate(days, GATE_DAYS)
    latest = ledger[-1] if ledger else None
    status = {
        "as_of": now.strftime("%Y-%m-%dT%H:%M:%SZ"),
        "started": ledger[0]["date"] if ledger else None,
        "initial": INITIAL,
        "equity": round(days[-1].equity, 2) if days else INITIAL,
        "btc_hold": round(days[-1].btc_hold, 2) if days else INITIAL,
        "settled_days": len(days),
        "today": None if not latest else {"date": latest["date"], "btc_w": float(latest["btc_w"]), "eth_w": float(latest["eth_w"]),
                                          "btc_signal": float(latest["btc_signal"]), "eth_signal": float(latest["eth_signal"]),
                                          "btc_price": float(latest["btc_exec"]), "eth_price": float(latest["eth_exec"])},
        "gate": {"status": gate.status, "required_streak": gate.required, "streak": gate.streak, "live_days": gate.days,
                 "positive_days": gate.positive_days, "cum_return_pct": gate.cum_return_pct, "max_dd_pct": gate.max_dd_pct,
                 "chance_streak_prob": None if gate.chance_streak_prob != gate.chance_streak_prob else gate.chance_streak_prob,
                 "warnings": gate.warnings},
        "days": [{"date": d.day.isoformat(), "pnl_pct": round(d.pnl_pct, 3), "equity": round(d.equity, 2), "btc_hold": round(d.btc_hold, 2),
                  "flat": d.flat, "backfilled": d.backfilled} for d in days[-60:]],
        "notes": notes,
    }
    print(json.dumps({k: status[k] for k in ("as_of", "equity", "btc_hold", "settled_days", "today", "gate", "notes")}, ensure_ascii=False, indent=1))
    if a.dry_run:
        return 0
    write_csv(PRICES, prices, PCOLS)
    write_csv(LEDGER, ledger, LCOLS)
    (DATA / "status.json").write_text(json.dumps(status, ensure_ascii=False, indent=1), encoding="utf-8")
    WEB_JSON.write_text(json.dumps(status, ensure_ascii=False), encoding="utf-8")
    (DATA / "STATUS.md").write_text(render_md(status), encoding="utf-8")
    return 0


def render_md(s: dict) -> str:
    g = s["gate"]
    lines = [
        "# وضعیت معامله کاغذی ربات روند BTC/ETH",
        "",
        f"- به‌روزرسانی: `{s['as_of']}`  •  شروع: `{s['started']}`  •  روزهای تسویه‌شده: **{s['settled_days']}**",
        f"- سرمایه کاغذی: **{s['equity']:,.2f}$** از {s['initial']:,.0f}$  •  نگهداری BTC در همین مدت: {s['btc_hold']:,.2f}$",
        f"- وضعیت شرط پول واقعی: **{g['status']}**  •  رشته روزهای مثبت: **{g['streak']}** از {g['required_streak']} لازم",
        f"- سود تجمعی {g['cum_return_pct']:+.2f}٪  •  بیشترین افت {g['max_dd_pct']:.2f}٪  •  روز مثبت {g['positive_days']} از {g['live_days']}",
    ]
    if s["today"]:
        t = s["today"]
        lines.append(f"- وزن امروز ({t['date']}): BTC {t['btc_w']:+.3f}، ETH {t['eth_w']:+.3f}")
    for w in g["warnings"]:
        lines.append(f"- ⚠️ {w}")
    lines += ["", "| روز | سود/زیان | سرمایه | نگهداری BTC | |", "| --- | --- | --- | --- | --- |"]
    for d in reversed(s["days"][-20:]):
        tag = "بدون پوزیشن" if d["flat"] else ("عقب‌افتاده" if d["backfilled"] else "")
        lines.append(f"| {d['date']} | {d['pnl_pct']:+.2f}٪ | {d['equity']:,.0f}$ | {d['btc_hold']:,.0f}$ | {tag} |")
    return "\n".join(lines) + "\n"


if __name__ == "__main__":
    sys.exit(main())
