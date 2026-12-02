from datetime import date, timedelta

import pytest

from ct.pipeline.drift import check_drift
from ct.pipeline.warehouse import build_silver
from tests.bronze_helpers import make_day, price_rows


def days(n, start="2026-10-01"):
    d0 = date.fromisoformat(start)
    return [(d0 + timedelta(days=i)).isoformat() for i in range(n)]


def build(day_rows: dict[str, list[dict]]):
    for d, rows in day_rows.items():
        make_day(d, {1: rows}, kind="archive")
    build_silver(list(day_rows))


def moved(n_total, n_halved, market=10.0):
    rows = price_rows(n_total, market=market)
    for r in rows[:n_halved]:
        r["marketPrice"] = market / 2.5
    return rows


def test_normal_day_passes(data_dir):
    build({"2026-11-30": price_rows(100), "2026-12-01": moved(100, 1)})
    r = check_drift("2026-12-01", "2026-11-30")
    assert r.share_big_moves == pytest.approx(0.01)
    assert not r.failed


def test_glitch_day_fails(data_dir):
    build({"2026-11-30": price_rows(100), "2026-12-01": moved(100, 40)})
    r = check_drift("2026-12-01", "2026-11-30")
    assert r.share_big_moves == pytest.approx(0.40)
    assert r.failed


def test_null_market_excluded(data_dir):
    prev = price_rows(100)
    for r in prev[:50]:
        r["marketPrice"] = None
    today = moved(100, 50)  # the 50 that move are the ones with no previous market
    build({"2026-11-30": prev, "2026-12-01": today})
    r = check_drift("2026-12-01", "2026-11-30")
    assert r.share_big_moves == 0.0
    assert r.population == 50


def test_sub_dollar_excluded(data_dir):
    build({"2026-11-30": price_rows(10, market=0.5), "2026-12-01": price_rows(10, market=0.1)})
    r = check_drift("2026-12-01", "2026-11-30")
    assert r.population == 0 and not r.failed


def test_short_history_uses_floor(data_dir):
    build({"2026-11-30": price_rows(100), "2026-12-01": moved(100, 3)})
    assert check_drift("2026-12-01", "2026-11-30").threshold == 0.05


def test_long_history_raises_threshold(data_dir):
    ds = days(41)
    rows = {}
    for i, d in enumerate(ds[:-1]):
        # alternate prices so every day 10% of variants double or halve against the day before
        r = price_rows(100)
        for x in r[:10]:
            x["marketPrice"] = 25.0 if i % 2 else 10.0
        rows[d] = r
    last = price_rows(100)
    for x in last[:20]:
        x["marketPrice"] = 100.0
    rows[ds[-1]] = last
    build(rows)
    r = check_drift(ds[-1], ds[-2])
    assert r.threshold == pytest.approx(0.30)
    assert r.share_big_moves == pytest.approx(0.20)
    assert not r.failed
