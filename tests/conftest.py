import json
from pathlib import Path

import pytest

FIX = Path(__file__).parent / "fixtures" / "tcgcsv"


def load_fixture(name: str) -> dict:
    return json.loads((FIX / name).read_text())


@pytest.fixture
def data_dir(tmp_path, monkeypatch):
    monkeypatch.setenv("CT_DATA_DIR", str(tmp_path))
    return tmp_path


@pytest.fixture(autouse=True)
def _no_archive_pause(monkeypatch):
    from ct.pipeline import backfill
    monkeypatch.setattr(backfill, "ARCHIVE_PAUSE_S", 0.0)
