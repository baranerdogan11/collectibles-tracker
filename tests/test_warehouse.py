import duckdb

from ct import paths
from ct.pipeline.warehouse import build_silver
from tests.bronze_helpers import make_day
from tests.conftest import load_fixture

PRODUCTS = load_fixture("products_23237.json")["results"]
PRICES = load_fixture("prices_23237.json")["results"]


def q(sql):
    return duckdb.sql(sql).fetchall()


def silver(name):
    return (paths.silver_dir() / name).as_posix()


def daily(date, prices=PRICES, products=PRODUCTS):
    make_day(date, {23237: prices}, products_by_group={23237: products})


def test_items_and_sets_written(data_dir):
    code = {"productId": 1, "name": "Code Card - 151 Booster Pack", "groupId": 23237, "extendedData": []}
    daily("2026-12-01", products=PRODUCTS + [code])
    build_silver(["2026-12-01"])
    assert q(f"select count(*) from '{silver('items.parquet')}'") == [(6,)]
    assert q(f"select count(*) from '{silver('sets.parquet')}'") == [(2,)]
    assert q(f"select kind, count(*) from '{silver('items.parquet')}' group by 1 order by 1") == [
        ("sealed", 2), ("single", 4)]


def test_price_obs_partitioned_by_month(data_dir):
    daily("2026-11-30")
    daily("2026-12-01")
    rep = build_silver(["2026-11-30", "2026-12-01"])
    assert (paths.silver_dir() / "price_obs" / "month=2026-11" / "data.parquet").exists()
    assert (paths.silver_dir() / "price_obs" / "month=2026-12" / "data.parquet").exists()
    assert rep.price_rows == 14


def test_rerun_same_day_no_duplicates(data_dir):
    daily("2026-12-01")
    build_silver(["2026-12-01"])
    build_silver(["2026-12-01"])
    assert q(f"select count(*) from '{silver('price_obs/*/*.parquet')}'") == [(7,)]


def test_month_rebuild_keeps_other_days(data_dir):
    daily("2026-12-01")
    build_silver(["2026-12-01"])
    daily("2026-12-02")
    build_silver(["2026-12-02"])
    assert q(f"select count(distinct date) from '{silver('price_obs/*/*.parquet')}'") == [(2,)]


def test_orphan_rows_counted(data_dir):
    extra = dict(PRICES[0], productId=999999)
    daily("2026-12-01", prices=PRICES + [extra])
    rep = build_silver(["2026-12-01"])
    assert rep.orphan_rows == 1
    obs = silver("price_obs/*/*.parquet")
    assert q(f"select count(*) from '{obs}' where item_id = 'pokemon:tcgp:999999'") == [(1,)]


def test_variants_distinct(data_dir):
    daily("2026-11-30")
    daily("2026-12-01")
    build_silver(["2026-11-30", "2026-12-01"])
    assert q(f"select count(*), count(distinct variant_id) from '{silver('variants.parquet')}'") == [(7, 7)]


def test_null_market_is_null_in_parquet(data_dir):
    daily("2026-12-01")
    build_silver(["2026-12-01"])
    rows = q(f"select market, low from '{silver('price_obs/*/*.parquet')}' where item_id = 'pokemon:tcgp:516997'")
    assert rows == [(None, 22.0)]


def test_archive_days_use_latest_daily_catalogue(data_dir):
    make_day("2024-02-08", {23237: PRICES}, kind="archive")
    daily("2026-12-01")
    rep = build_silver(["2024-02-08", "2026-12-01"])
    assert rep.orphan_rows == 0
    assert q(f"select count(*) from '{silver('price_obs/month=2024-02/data.parquet')}'") == [(7,)]
