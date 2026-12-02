import json
from datetime import date
from types import SimpleNamespace as NS

from ct import paths
from ct.pipeline.run import run_daily
from ct.pipeline.warehouse import build_silver
from tests.bronze_helpers import make_day, price_rows


def stages(**override):
    calls = []

    def rec(name, value):
        def f(*a, **k):
            calls.append(name)
            if isinstance(value, Exception):
                raise value
            return value
        return f

    s = {
        "fetch": rec("fetch", NS(price_date="2026-12-01", already_done=False, groups=2, products=12, prices=14,
                                skipped_groups=[])),
        "gate": rec("gate", NS(failures=[], warnings=["gw"])),
        "silver": rec("silver", NS(price_rows=14, orphan_rows=0, items=6, sets=2, months_rebuilt=1)),
        "assertions": rec("assertions", NS(failures=[], warnings=[], checks_run=9)),
        "drift": rec("drift", NS(share_big_moves=0.01, threshold=0.05, failed=False, population=7)),
    }
    s.update({k: rec(k, v) for k, v in override.items()})
    return s, calls


TODAY = date(2026, 12, 1)


def status():
    return json.loads(paths.status_path().read_text())


def test_happy_path_status_ok(data_dir):
    make_day("2026-11-30", {1: price_rows(3)})
    s, calls = stages()
    st = run_daily(client=None, today=TODAY, stages=s)
    assert calls == ["fetch", "gate", "silver", "assertions", "drift"]
    assert st["ok"] is True and st["stage_failed"] is None and st["price_date"] == "2026-12-01"
    assert st["warnings"] == ["gw"]
    assert st["counts"]["price_rows"] == 14
    assert status() == st


def test_gate_failure_stops_before_silver(data_dir):
    s, calls = stages(gate=NS(failures=["bad"], warnings=[]))
    st = run_daily(client=None, today=TODAY, stages=s)
    assert calls == ["fetch", "gate"]
    assert st["ok"] is False and st["stage_failed"] == "gate" and st["failures"] == ["bad"]


def test_drift_failure_reported(data_dir):
    make_day("2026-11-30", {1: price_rows(3)})
    s, calls = stages(drift=NS(share_big_moves=0.4, threshold=0.05, failed=True, population=7))
    st = run_daily(client=None, today=TODAY, stages=s)
    assert st["ok"] is False and st["stage_failed"] == "drift"


def test_first_day_skips_drift(data_dir):
    s, calls = stages(drift=NS(share_big_moves=0.4, threshold=0.05, failed=True, population=7))
    st = run_daily(client=None, today=TODAY, stages=s)
    assert "drift" not in calls and st["ok"] is True


def test_noop_when_already_done(data_dir):
    make_day("2026-12-01", {1: price_rows(3)}, kind="archive")
    build_silver(["2026-12-01"])
    s, calls = stages(fetch=NS(price_date="2026-12-01", already_done=True, groups=0, products=0, prices=0,
                               skipped_groups=[]))
    st = run_daily(client=None, today=TODAY, stages=s)
    assert calls == ["fetch"]
    assert st["ok"] is True and st["noop"] is True


def test_status_written_on_exception(data_dir):
    s, _ = stages(silver=RuntimeError("disk full"))
    st = run_daily(client=None, today=TODAY, stages=s)
    assert st["ok"] is False and st["stage_failed"] == "silver"
    assert "disk full" in st["failures"][0]
    assert status()["stage_failed"] == "silver"


def test_consecutive_failures_counted_and_reset(data_dir):
    bad, _ = stages(gate=NS(failures=["bad"], warnings=[]))
    assert run_daily(client=None, today=TODAY, stages=bad)["consecutive_failures"] == 1
    assert run_daily(client=None, today=TODAY, stages=bad)["consecutive_failures"] == 2
    good, _ = stages()
    assert run_daily(client=None, today=TODAY, stages=good)["consecutive_failures"] == 0


def test_previous_date_is_latest_complete_day_before(data_dir):
    make_day("2026-11-29", {1: price_rows(3)})
    make_day("2026-11-30", {1: price_rows(3)})
    seen = {}

    def gate(d, prev):
        seen["prev"] = prev
        return NS(failures=[], warnings=[])

    s, _ = stages()
    s["gate"] = gate
    run_daily(client=None, today=TODAY, stages=s)
    assert seen["prev"] == "2026-11-30"
