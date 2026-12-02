import json
import shutil

import pytest

from ct import paths
from ct.io import read_json_gz
from ct.pipeline.backfill import ArchiveCorrupt, ArchiveMissing, backfill, extract_category
from tests.conftest import FIX, load_fixture

ARCHIVE = FIX / "archive"


def fake_download(missing=()):
    def download(date, dest):
        if date in missing:
            raise ArchiveMissing(date)
        p = dest / f"prices-{date}.ppmd.7z"
        p.write_text("x")
        return p
    return download


def fake_extract(corrupt=()):
    def extract(archive, out_dir):
        date = archive.name[len("prices-"):-len(".ppmd.7z")]
        if date in corrupt:
            raise ArchiveCorrupt(date)
        shutil.copytree(ARCHIVE / "2024-02-08", out_dir / date)
        return out_dir
    return extract


def test_extract_category_copies_prices(data_dir):
    n = extract_category(ARCHIVE, "2024-02-08")
    d = paths.bronze_dir("2024-02-08")
    assert n == 1
    assert read_json_gz(d / "23237" / "prices.json.gz") == load_fixture("prices_23237.json")["results"]
    assert (d / "_SUCCESS").read_text() == "archive"


def test_backfill_runs_each_day(data_dir):
    rep = backfill("2024-02-08", "2024-02-10", download=fake_download(), extract=fake_extract())
    assert rep.days_done == 3 and rep.gaps == []
    assert (paths.bronze_dir("2024-02-10") / "23237" / "prices.json.gz").exists()


def test_backfill_skips_existing_days(data_dir):
    backfill("2024-02-08", "2024-02-09", download=fake_download(), extract=fake_extract())
    rep = backfill("2024-02-08", "2024-02-10", download=fake_download(), extract=fake_extract())
    assert rep.days_skipped_existing == 2 and rep.days_done == 1


def test_missing_archive_recorded_as_gap(data_dir):
    rep = backfill("2024-02-08", "2024-02-10", download=fake_download(missing={"2024-02-09"}), extract=fake_extract())
    assert rep.gaps == [{"date": "2024-02-09", "reason": "missing"}]
    assert rep.days_done == 2
    assert json.loads((paths.data_root() / "backfill_gaps.json").read_text()) == rep.gaps


def test_corrupt_archive_recorded_as_gap(data_dir):
    rep = backfill("2024-02-08", "2024-02-09", download=fake_download(), extract=fake_extract(corrupt={"2024-02-08"}))
    assert rep.gaps == [{"date": "2024-02-08", "reason": "corrupt"}]
    assert not (paths.bronze_dir("2024-02-08") / "_SUCCESS").exists()


def test_gap_log_keeps_one_entry_per_date(data_dir):
    dl = fake_download(missing={"2024-02-09"})
    backfill("2024-02-08", "2024-02-09", download=dl, extract=fake_extract())
    backfill("2024-02-08", "2024-02-09", download=dl, extract=fake_extract())
    assert json.loads((paths.data_root() / "backfill_gaps.json").read_text()) == [
        {"date": "2024-02-09", "reason": "missing"}]


def test_dates_before_2024_02_08_rejected(data_dir):
    with pytest.raises(ValueError):
        backfill("2024-01-01", "2024-02-09", download=fake_download(), extract=fake_extract())


def test_end_before_start_rejected(data_dir):
    with pytest.raises(ValueError):
        backfill("2024-03-01", "2024-02-09", download=fake_download(), extract=fake_extract())
