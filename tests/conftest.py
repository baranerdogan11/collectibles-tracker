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


@pytest.fixture
def pg():
    """A clean Postgres connection. Set TEST_DATABASE_URL (CI starts a throwaway Postgres); skipped otherwise."""
    import os
    url = os.environ.get("TEST_DATABASE_URL")
    if not url:
        pytest.skip("TEST_DATABASE_URL not set")
    import psycopg
    conn = psycopg.connect(url, autocommit=True)
    for s in ("staging", "retired", "public"):
        conn.execute(f"drop schema if exists {s} cascade")
    conn.execute("create schema public")
    yield conn
    conn.close()
