import pytest

from ct import paths
from ct.io import read_json_gz
from ct.pipeline.fetch import fetch_day
from tests.conftest import load_fixture


class FakeClient:
    def __init__(self, skip_prices=(), fail_on=None):
        self.calls = []
        self.skip_prices = set(skip_prices)
        self.fail_on = fail_on

    def last_updated(self):
        self.calls.append("last_updated")
        return "2026-12-01"

    def groups(self):
        self.calls.append("groups")
        return load_fixture("groups.json")["results"]

    def products(self, gid):
        self.calls.append(("products", gid))
        if self.fail_on == gid:
            raise RuntimeError("boom")
        return load_fixture("products_23237.json")["results"]

    def prices(self, gid):
        self.calls.append(("prices", gid))
        if gid in self.skip_prices:
            return None
        return load_fixture("prices_23237.json")["results"]


def test_writes_bronze_files(data_dir):
    rep = fetch_day(FakeClient())
    d = paths.bronze_dir("2026-12-01")
    assert (d / "groups.json.gz").exists()
    for gid in (23237, 24955):
        assert (d / str(gid) / "products.json.gz").exists()
        assert len(read_json_gz(d / str(gid) / "prices.json.gz")) == 7
    assert (d / "_SUCCESS").read_text() == "daily"
    assert (rep.price_date, rep.groups, rep.products, rep.prices) == ("2026-12-01", 2, 12, 14)
    assert rep.already_done is False


def test_second_run_is_noop(data_dir):
    fetch_day(FakeClient())
    c = FakeClient()
    rep = fetch_day(c)
    assert rep.already_done is True
    assert c.calls == ["last_updated"]


def test_force_refetches(data_dir):
    fetch_day(FakeClient())
    rep = fetch_day(FakeClient(), force=True)
    assert rep.already_done is False and rep.prices == 14


def test_skipped_group_reported(data_dir):
    rep = fetch_day(FakeClient(skip_prices={24955}))
    d = paths.bronze_dir("2026-12-01")
    assert rep.skipped_groups == [24955]
    assert (d / "23237" / "prices.json.gz").exists()
    assert not (d / "24955" / "prices.json.gz").exists()


def test_partial_run_has_no_success_marker(data_dir):
    with pytest.raises(RuntimeError):
        fetch_day(FakeClient(fail_on=24955))
    assert not (paths.bronze_dir("2026-12-01") / "_SUCCESS").exists()
