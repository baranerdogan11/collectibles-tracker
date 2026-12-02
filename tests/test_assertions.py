import pyarrow as pa
import pyarrow.parquet as pq

from ct import paths
from ct.pipeline.assertions import run_assertions
from ct.pipeline.warehouse import ITEMS_SCHEMA, PRICE_SCHEMA, SETS_SCHEMA, build_silver
from tests.bronze_helpers import make_day
from tests.conftest import load_fixture

PRODUCTS = load_fixture("products_23237.json")["results"]
PRICES = load_fixture("prices_23237.json")["results"]
DAY = "2026-12-01"


def good_silver():
    make_day(DAY, {23237: PRICES}, products_by_group={23237: PRODUCTS})
    build_silver([DAY])


def append(table: str, row: dict, schema):
    path = paths.silver_dir() / table
    t = pq.ParquetFile(path).read()  # read_table would add a hive "month" column
    pq.write_table(pa.concat_tables([t, pa.Table.from_pylist([row], schema=schema)]), path)


def price(**kw):
    r = {"variant_id": "pokemon:tcgp:502558:holofoil", "item_id": "pokemon:tcgp:502558", "variant": "Holofoil",
         "date": DAY, "source": "tcgcsv", "currency": "USD", "market": 5.0, "low": 4.0, "mid": 5.0, "high": 9.0,
         "direct_low": None}
    r.update(kw)
    return r


def test_good_silver_passes(data_dir):
    good_silver()
    r = run_assertions(DAY)
    assert r.failures == []
    assert r.checks_run == 9


def test_duplicate_price_key_fails(data_dir):
    good_silver()
    append("price_obs/month=2026-12/data.parquet", price(), PRICE_SCHEMA)
    assert "price_obs_pk_unique" in " ".join(run_assertions(DAY).failures)


def test_duplicate_item_fails(data_dir):
    good_silver()
    item = pq.read_table(paths.silver_dir() / "items.parquet").to_pylist()[0]
    append("items.parquet", item, ITEMS_SCHEMA)
    assert "items_pk_unique" in " ".join(run_assertions(DAY).failures)


def test_duplicate_set_fails(data_dir):
    good_silver()
    s = pq.read_table(paths.silver_dir() / "sets.parquet").to_pylist()[0]
    append("sets.parquet", s, SETS_SCHEMA)
    assert "sets_pk_unique" in " ".join(run_assertions(DAY).failures)


def test_unknown_set_fails(data_dir):
    good_silver()
    item = dict(pq.read_table(paths.silver_dir() / "items.parquet").to_pylist()[0], item_id="pokemon:tcgp:1",
                set_id="pokemon:tcgp:404")
    append("items.parquet", item, ITEMS_SCHEMA)
    assert "items_set_exists" in " ".join(run_assertions(DAY).failures)


def test_negative_price_fails(data_dir):
    good_silver()
    append("price_obs/month=2026-12/data.parquet", price(variant_id="v:neg", market=-1.0), PRICE_SCHEMA)
    assert "prices_non_negative" in " ".join(run_assertions(DAY).failures)


def test_no_prices_today_fails(data_dir):
    good_silver()
    assert "today_has_prices" in " ".join(run_assertions("2026-12-02").failures)


def test_low_gt_market_is_warning_only(data_dir):
    good_silver()
    append("price_obs/month=2026-12/data.parquet", price(variant_id="v:odd", low=7.0, market=5.0), PRICE_SCHEMA)
    r = run_assertions(DAY)
    assert r.failures == []
    assert "low_le_market_le_high" in " ".join(r.warnings)


def test_many_orphans_warn(data_dir):
    good_silver()
    for i in range(3):
        append("price_obs/month=2026-12/data.parquet", price(variant_id=f"o:{i}", item_id=f"pokemon:tcgp:9{i}"),
               PRICE_SCHEMA)
    r = run_assertions(DAY)
    assert r.failures == []
    assert "orphans_today_le_2pct" in " ".join(r.warnings)
