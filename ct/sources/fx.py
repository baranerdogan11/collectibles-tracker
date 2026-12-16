"""Daily exchange rates from Frankfurter (https://frankfurter.dev): free, no key, European Central Bank data.

The app shows prices in USD, GBP or TRY. TCGplayer prices are USD, so we need how many pounds and lira one dollar
buys. We ask Frankfurter's ECB endpoint with USD as the base:

    GET https://api.frankfurter.dev/v2/providers/ecb/rates?base=USD&quotes=GBP,TRY
    -> [{"date": "2026-12-15", "base": "USD", "quote": "GBP", "rate": 0.7797}, {... "quote": "TRY" ...}]

The ECB publishes once per working day (around 16:00 CET). On a weekend or ECB holiday Frankfurter answers with the
latest published day, dated that day, and we store it under that date: Sunday's run rewrites Friday's rows.

`update()` adds the day to data/silver/fx_rates.parquet (date, currency, per_usd; one row per date and currency).
The workflow pushes silver to R2 and ct/publish.py copies the last 30 days into the app database's fx_rates table.

usage: python -m ct.sources.fx [YYYY-MM-DD]     (exit 1 when Frankfurter can't be reached)
"""
import json
import sys
import time
from datetime import date

import pandas as pd
import requests

from ct import paths
from ct.sources.pokemon.tcgcsv import USER_AGENT

URL = "https://api.frankfurter.dev/v2/providers/ecb/rates"
CURRENCIES = ("GBP", "TRY")
ATTEMPTS = 3


class FxError(RuntimeError):
    pass


def silver_path():
    return paths.silver_dir() / "fx_rates.parquet"


def _get(session: requests.Session, params: dict, backoff_s: float) -> list[dict]:
    """GET with retries on server and connection errors. Raises FxError when retries run out."""
    last = None
    for attempt in range(ATTEMPTS):
        try:
            r = session.get(URL, params=params, timeout=30)
        except requests.RequestException as e:
            last = e
        else:
            if r.status_code < 500:
                r.raise_for_status()
                return r.json()
            last = f"HTTP {r.status_code}"
        if attempt < ATTEMPTS - 1 and backoff_s:
            time.sleep(backoff_s * (attempt + 1))
    raise FxError(f"{URL}: {last}")


def fetch_rates(day: date | None = None, session: requests.Session | None = None,
                backoff_s: float = 2.0) -> tuple[date, dict[str, float]]:
    """The ECB rates for `day` (default: the latest), as (the date the ECB published them, {currency: per_usd})."""
    session = session or requests.Session()
    session.headers["User-Agent"] = USER_AGENT
    params = {"base": "USD", "quotes": ",".join(CURRENCIES)}
    if day is not None:
        params["date"] = day.isoformat()
    body = _get(session, params, backoff_s)
    if not isinstance(body, list):
        raise FxError(f"unexpected answer from Frankfurter: {str(body)[:200]}")
    rows = {r["quote"]: r for r in body if isinstance(r, dict) and r.get("base") == "USD"}
    bad = [c for c in CURRENCIES if c not in rows or not rows[c].get("rate") or rows[c]["rate"] <= 0]
    if bad:
        raise FxError(f"no usable rate for {', '.join(bad)} in Frankfurter's answer")
    dates = {rows[c]["date"] for c in CURRENCIES}
    if len(dates) != 1:
        raise FxError(f"rates from different days: {sorted(dates)}")
    return date.fromisoformat(dates.pop()), {c: float(rows[c]["rate"]) for c in CURRENCIES}


def update(day: date | None = None, session: requests.Session | None = None) -> dict:
    """Fetch one day and write it into silver, replacing any rows already stored for that date."""
    published, rates = fetch_rates(day, session)
    new = pd.DataFrame([{"date": published, "currency": c, "per_usd": r} for c, r in rates.items()])
    f = silver_path()
    if f.exists():
        old = pd.read_parquet(f)
        new = pd.concat([old[pd.to_datetime(old["date"]).dt.date != published], new], ignore_index=True)
    f.parent.mkdir(parents=True, exist_ok=True)
    new["date"] = pd.to_datetime(new["date"]).dt.date
    new.sort_values(["date", "currency"]).to_parquet(f, index=False)
    return {"date": published.isoformat(), "rates": rates}


def main() -> None:
    day = date.fromisoformat(sys.argv[1]) if len(sys.argv) > 1 else None
    try:
        print(json.dumps(update(day)))
    except (FxError, requests.RequestException) as e:
        sys.exit(f"exchange rates not updated, yesterday's stay: {e}")


if __name__ == "__main__":
    main()
