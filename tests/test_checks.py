from ct import paths
from ct.pipeline.checks import check_bronze
from tests.bronze_helpers import make_day, price_rows


def test_passes_on_normal_day(data_dir):
    make_day("2026-11-30", {1: price_rows(100)})
    make_day("2026-12-01", {1: price_rows(100)})
    r = check_bronze("2026-12-01", "2026-11-30")
    assert r.failures == [] and r.warnings == []


def test_first_day_without_previous_passes(data_dir):
    make_day("2026-12-01", {1: price_rows(5)})
    assert check_bronze("2026-12-01", None).failures == []


def test_fails_without_success_marker(data_dir):
    make_day("2026-12-01", {1: price_rows(5)})
    (paths.bronze_dir("2026-12-01") / "_SUCCESS").unlink()
    assert any("_SUCCESS" in f for f in check_bronze("2026-12-01", None).failures)


def test_fails_on_zero_prices(data_dir):
    make_day("2026-12-01", {})
    assert any("no price rows" in f for f in check_bronze("2026-12-01", None).failures)


def test_fails_on_big_row_drop(data_dir):
    make_day("2026-11-30", {1: price_rows(100)})
    make_day("2026-12-01", {1: price_rows(80)})
    assert any("90%" in f for f in check_bronze("2026-12-01", "2026-11-30").failures)


def test_warns_on_missing_group(data_dir):
    make_day("2026-11-30", {1: price_rows(100), 2: price_rows(2)})
    make_day("2026-12-01", {1: price_rows(100)})
    r = check_bronze("2026-12-01", "2026-11-30")
    assert r.failures == []
    assert any("2" in w and "no prices" in w for w in r.warnings)


def test_daily_day_requires_groups(data_dir):
    make_day("2026-12-01", {1: price_rows(5)})
    (paths.bronze_dir("2026-12-01") / "groups.json.gz").unlink()
    assert any("groups.json.gz" in f for f in check_bronze("2026-12-01", None).failures)


def test_archive_day_does_not_require_groups(data_dir):
    make_day("2024-02-08", {1: price_rows(5)}, kind="archive")
    assert check_bronze("2024-02-08", None).failures == []
