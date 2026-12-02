"""Daily pipeline: fetch -> gate -> silver -> assertions -> drift, then status.json.

The first failing stage stops the run, so nothing built from a bad feed is ever synced back to R2; the
workflow only pushes data/ when status says ok. status.json always records the verdict, warnings, counts
and how many runs in a row have failed. A price date more than 2 days old fails the run (stage "staleness")
even when there is nothing new to do, so a feed that stops updating can't look healthy. A day already in
bronze but missing from silver (an interrupted push) is rebuilt rather than skipped.

usage: python -m ct.pipeline.run    (exit 1 when the run failed)
"""
import json
import sys
from datetime import UTC, date, datetime

from ct import paths
from ct.io import write_text_atomic
from ct.pipeline.assertions import run_assertions
from ct.pipeline.checks import check_bronze
from ct.pipeline.drift import check_drift
from ct.pipeline.fetch import fetch_day
from ct.pipeline.warehouse import build_silver, complete_days, silver_dates

MAX_STALENESS_DAYS = 2

DEFAULT_STAGES = {"fetch": fetch_day, "gate": check_bronze, "silver": build_silver,
                  "assertions": run_assertions, "drift": check_drift}


def _previous_failures() -> int:
    p = paths.status_path()
    if not p.exists():
        return 0
    try:
        prev = json.loads(p.read_text())
    except ValueError:
        return 0
    return 0 if prev.get("ok") else int(prev.get("consecutive_failures", 0))


def run_daily(client, stages: dict | None = None, today: date | None = None) -> dict:
    s = {**DEFAULT_STAGES, **(stages or {})}
    st = {"price_date": None, "ok": False, "noop": False, "stage_failed": None, "failures": [], "warnings": [],
          "counts": {}}
    stage = "fetch"
    try:
        fetched = s["fetch"](client)
        st["price_date"] = d = fetched.price_date
        st["counts"].update(groups=fetched.groups, products=fetched.products, prices=fetched.prices)
        if fetched.skipped_groups:
            st["warnings"].append(f"skipped groups (no prices): {fetched.skipped_groups}")
        if getattr(fetched, "skipped_product_groups", None):
            st["warnings"].append(f"skipped groups (no products): {fetched.skipped_product_groups}")

        stage = "staleness"
        age = ((today or datetime.now(UTC).date()) - date.fromisoformat(d)).days
        if age > MAX_STALENESS_DAYS:
            st["failures"].append(f"price date {d} is {age} days old (TCGCSV has not updated)")
            st["stage_failed"] = stage
            return _finish(st)
        if fetched.already_done and d in silver_dates():
            st["ok"] = st["noop"] = True
            return _finish(st)
        earlier = [x for x in complete_days() if x < d]
        prev = earlier[-1] if earlier else None

        stage = "gate"
        gate = s["gate"](d, prev)
        st["warnings"] += gate.warnings
        if gate.failures:
            st["failures"] += gate.failures
            st["stage_failed"] = stage
            return _finish(st)

        stage = "silver"
        silver = s["silver"]([d])
        st["counts"].update(price_rows=silver.price_rows, orphan_rows=silver.orphan_rows, items=silver.items,
                            sets=silver.sets)

        stage = "assertions"
        a = s["assertions"](d)
        st["warnings"] += a.warnings
        st["counts"]["checks_run"] = a.checks_run
        if a.failures:
            st["failures"] += a.failures
            st["stage_failed"] = stage
            return _finish(st)

        stage = "drift"
        if prev:
            dr = s["drift"](d, prev)
            st["counts"].update(drift_share=round(dr.share_big_moves, 4), drift_threshold=round(dr.threshold, 4),
                                drift_population=dr.population,
                                market_prices=getattr(dr, "market_count_today", None),
                                market_prices_prev=getattr(dr, "market_count_prev", None))
            if dr.failed:
                st["failures"].append(f"drift: {dr.share_big_moves:.1%} of prices doubled or halved "
                                      f"(threshold {dr.threshold:.1%}); market prices today "
                                      f"{getattr(dr, 'market_count_today', '?')} vs "
                                      f"{getattr(dr, 'market_count_prev', '?')} the day before")
                st["stage_failed"] = stage
                return _finish(st)
        st["ok"] = True
    except Exception as e:  # any crash is recorded, never silent
        st["failures"].append(f"{stage}: {type(e).__name__}: {e}")
        st["stage_failed"] = stage
    return _finish(st)


def _finish(st: dict) -> dict:
    st["consecutive_failures"] = 0 if st["ok"] else _previous_failures() + 1
    st["finished_at"] = datetime.now(UTC).isoformat(timespec="seconds")
    write_text_atomic(paths.status_path(), json.dumps(st, indent=1))
    return st


def main() -> None:
    from ct.sources.pokemon.tcgcsv import TcgcsvClient
    st = run_daily(TcgcsvClient())
    print(json.dumps(st, indent=1))
    sys.exit(0 if st["ok"] else 1)


if __name__ == "__main__":
    main()
