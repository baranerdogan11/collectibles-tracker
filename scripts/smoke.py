"""Check a deployed API end to end: python scripts/smoke.py https://<your-app>.vercel.app

Calls /health, searches for "charizard", opens the first result, loads its chart and locked forecast, then checks
the exchange rates (/fx). Prints one line per check and exits 1 on the first failure. Standard library only, so
it runs anywhere.
"""
import json
import sys
import time
import urllib.parse
import urllib.request
from datetime import UTC, date, datetime, timedelta


def get(base: str, path: str) -> dict:
    t = time.perf_counter()
    with urllib.request.urlopen(base.rstrip("/") + path, timeout=30) as r:
        body = json.load(r)
    print(f"ok  {path}  ({(time.perf_counter() - t) * 1000:.0f} ms)")
    return body


FX_MAX_AGE = timedelta(days=7)   # the ECB skips weekends and holidays (Christmas to New Year can be 4 days)


def check_fx(fx: dict, today: date | None = None) -> None:
    """The app converts prices with these: GBP and TRY above zero, and no more than FX_MAX_AGE old (a fetch that
    fails every night would otherwise leave the app on old rates without anyone noticing)."""
    today = today or datetime.now(UTC).date()
    assert today - date.fromisoformat(fx["date"]) <= FX_MAX_AGE, f"/fx rates are from {fx['date']}, over a week old"
    for c in ("GBP", "TRY"):
        rate = fx.get("rates", {}).get(c)
        assert isinstance(rate, (int, float)) and rate > 0, f"/fx has no usable {c} rate: {fx}"


def main(base: str) -> None:
    health = get(base, "/health")
    assert health["ok"] and health["price_date"], f"nothing published yet: {health}"
    found = get(base, "/search?q=charizard")["results"]
    assert found, "search found nothing for charizard"
    item = get(base, "/items/" + urllib.parse.quote(found[0]["item_id"]))
    assert item["variants"], f"{item['item_id']} has no variants"
    chart = get(base, f"/variants/{urllib.parse.quote(item['variants'][0]['variant_id'])}/history?range=3m")
    assert chart["prices"], "empty chart"
    locked = get(base, f"/variants/{urllib.parse.quote(item['variants'][0]['variant_id'])}/forecast")
    assert locked.get("locked") is True, "the forecast should be locked for everyone until Feature 8"
    fx = get(base, "/fx")
    check_fx(fx)
    print(f"all good: prices from {health['price_date']}, {found[0]['name']} has {len(chart['prices'])} days in 3m, "
          f"1 USD = {fx['rates']['GBP']} GBP = {fx['rates']['TRY']} TRY on {fx['date']}")


if __name__ == "__main__":
    if len(sys.argv) != 2:
        sys.exit(__doc__)
    try:
        main(sys.argv[1])
    except (AssertionError, OSError) as e:
        sys.exit(f"FAIL: {e}")
