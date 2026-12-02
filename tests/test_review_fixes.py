"""Regression tests for the whole-branch review findings (each failed before its fix)."""
import json
import shutil
from datetime import date, timedelta
from types import SimpleNamespace as NS

import duckdb
import requests

from ct import paths
from ct.io import write_json_gz
from ct.pipeline.assertions import latest_silver_date
from ct.pipeline.backfill import backfill, exit_code, extract_category
from ct.pipeline.checks import check_bronze
from ct.pipeline.drift import check_drift
from ct.pipeline.run import run_daily
from ct.pipeline.warehouse import build_silver
from tests.bronze_helpers import make_day, price_rows
from tests.conftest import FIX, load_fixture
from tests.test_run import stages

PRODUCTS = load_fixture("products_23237.json")["results"]
PRICES = load_fixture("prices_23237.json")["results"]
ARCHIVE = FIX / "archive"


# Critical 1: a day whose market prices are all NULL must not pass drift
def test_all_null_market_day_fails_drift(data_dir):
    nulls = price_rows(100)
    for r in nulls:
        r["marketPrice"] = None
    make_day("2026-11-30", {1: price_rows(100)}, kind="archive")
    make_day("2026-12-01", {1: nulls}, kind="archive")
    build_silver(["2026-11-30", "2026-12-01"])
    r = check_drift("2026-12-01", "2026-11-30")
    assert r.failed and r.market_count_today == 0 and r.market_count_prev == 100


def test_drop_to_zero_counts_as_missing_market(data_dir):
    zeros = price_rows(100, market=0.0)
    make_day("2026-11-30", {1: price_rows(100)}, kind="archive")
    make_day("2026-12-01", {1: zeros}, kind="archive")
    build_silver(["2026-11-30", "2026-12-01"])
    assert check_drift("2026-12-01", "2026-11-30").failed


# Critical 2: transient errors and bad JSON become gaps; the backfill continues
def _dl(date_, dest):
    p = dest / f"prices-{date_}.ppmd.7z"
    p.write_text("x")
    return p


def _extract_from(src):
    def extract(archive, out_dir):
        d = archive.name[len("prices-"):-len(".ppmd.7z")]
        shutil.copytree(src, out_dir / d)
        return out_dir
    return extract


def test_network_error_recorded_as_gap(data_dir):
    def dl(d, dest):
        if d == "2024-02-09":
            raise requests.ConnectionError("reset")
        return _dl(d, dest)
    rep = backfill("2024-02-08", "2024-02-10", download=dl, extract=_extract_from(ARCHIVE / "2024-02-08"))
    assert rep.gaps == [{"date": "2024-02-09", "reason": "error"}]
    assert rep.days_done == 2


def test_invalid_json_recorded_as_corrupt(data_dir, tmp_path):
    bad = tmp_path / "bad" / "3" / "23237"
    bad.mkdir(parents=True)
    (bad / "prices").write_text("{not json")
    rep = backfill("2024-02-08", "2024-02-08", download=_dl, extract=_extract_from(tmp_path / "bad"))
    assert rep.gaps == [{"date": "2024-02-08", "reason": "corrupt"}]


def test_gaps_written_after_each_day(data_dir):
    calls = []

    def dl(d, dest):
        calls.append(d)
        if d == "2024-02-08":
            raise requests.HTTPError("502")
        if d == "2024-02-09":
            assert json.loads((paths.data_root() / "backfill_gaps.json").read_text())[0]["date"] == "2024-02-08"
        return _dl(d, dest)
    backfill("2024-02-08", "2024-02-09", download=dl, extract=_extract_from(ARCHIVE / "2024-02-08"))
    assert calls == ["2024-02-08", "2024-02-09"]


# Important 1: layout without a date folder works; no category files is its own reason; too many gaps exit 1
def test_layout_without_date_folder(data_dir, tmp_path):
    root = tmp_path / "x"
    shutil.copytree(ARCHIVE / "2024-02-08", root)  # root/3/23237/prices, no date folder
    assert extract_category(root, "2024-02-08") == 1


def test_no_category_files_reason(data_dir, tmp_path):
    empty = tmp_path / "e" / "1" / "99"
    empty.mkdir(parents=True)
    (empty / "prices").write_text('{"results": [{"productId": 1}]}')
    rep = backfill("2024-02-08", "2024-02-08", download=_dl, extract=_extract_from(tmp_path / "e"))
    assert rep.gaps == [{"date": "2024-02-08", "reason": "no_category_files"}]


def test_exit_code_when_gaps_over_10pct():
    assert exit_code(NS(days_done=9, days_skipped_existing=0, gaps=[{"date": "x"}])) == 0
    assert exit_code(NS(days_done=8, days_skipped_existing=0, gaps=[{"date": "x"}, {"date": "y"}])) == 1
    assert exit_code(NS(days_done=0, days_skipped_existing=5, gaps=[])) == 0


# Important 3: a stale price date fails even when the run would be a no-op
def test_stale_price_date_fails(data_dir):
    old = (date.today() - timedelta(days=5)).isoformat()
    s, _ = stages(fetch=NS(price_date=old, already_done=True, groups=0, products=0, prices=0,
                           skipped_groups=[], skipped_product_groups=[]))
    st = run_daily(client=None, stages=s)
    assert st["ok"] is False and st["stage_failed"] == "staleness"


# Important 4: bronze done but silver missing the day -> the run rebuilds instead of no-op
def test_noop_rebuilds_when_silver_lacks_day(data_dir):
    today = date.today().isoformat()
    make_day(today, {23237: PRICES}, products_by_group={23237: PRODUCTS})
    s, calls = stages(fetch=NS(price_date=today, already_done=True, groups=0, products=0, prices=0,
                               skipped_groups=[], skipped_product_groups=[]))
    st = run_daily(client=None, stages=s)
    assert "silver" in calls and st["noop"] is False


# Important 6: helper the backfill workflow uses to assert silver before pushing it
def test_latest_silver_date(data_dir):
    make_day("2024-02-08", {23237: PRICES}, kind="archive")
    make_day("2024-02-10", {23237: PRICES}, kind="archive")
    build_silver(["2024-02-08", "2024-02-10"])
    assert latest_silver_date() == "2024-02-10"


# Important 7: a gutted catalogue fails the gate
def test_product_count_drop_fails_gate(data_dir):
    make_day("2026-11-30", {1: price_rows(10)}, products_by_group={1: PRODUCTS, 2: PRODUCTS})
    make_day("2026-12-01", {1: price_rows(10)}, products_by_group={1: PRODUCTS[:1]})
    assert any("products" in f for f in check_bronze("2026-12-01", "2026-11-30").failures)


# Important 8: excluded products (Code Cards) don't land in price_obs as orphans
def test_code_card_prices_dropped(data_dir):
    code = {"productId": 1, "name": "Code Card - 151 Booster Pack", "groupId": 23237, "extendedData": []}
    code_price = dict(PRICES[0], productId=1)
    make_day("2026-12-01", {23237: PRICES + [code_price]}, products_by_group={23237: PRODUCTS + [code]})
    rep = build_silver(["2026-12-01"])
    assert rep.orphan_rows == 0
    glob = (paths.silver_dir() / "price_obs/*/*.parquet").as_posix()
    assert duckdb.sql(f"select count(*) from '{glob}' where item_id = 'pokemon:tcgp:1'").fetchall() == [(0,)]


# Minor-adjacent (Review Focus 1): groups skipped for products are reported
def test_product_skips_reported(data_dir):
    from ct.pipeline.fetch import fetch_day
    from tests.test_fetch import FakeClient

    class C(FakeClient):
        def products(self, gid):
            return None if gid == 24955 else super().products(gid)
    rep = fetch_day(C())
    assert rep.skipped_product_groups == [24955]


def _unused():  # keep write_json_gz import referenced for helpers that may need it
    return write_json_gz


def test_gap_reason_detail_logged_to_stderr(data_dir, capsys):
    def dl(d, dest):
        if d == "2024-02-09":
            raise OSError(28, "No space left on device")
        return _dl(d, dest)
    backfill("2024-02-08", "2024-02-09", download=dl, extract=_extract_from(ARCHIVE / "2024-02-08"))
    err = capsys.readouterr().err
    assert "2024-02-09" in err and "error" in err and "No space left on device" in err
