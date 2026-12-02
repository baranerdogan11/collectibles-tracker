from pathlib import Path

from ct import paths


def test_data_root_env_override(monkeypatch):
    monkeypatch.setenv("CT_DATA_DIR", "/tmp/x")
    assert paths.data_root() == Path("/tmp/x")


def test_data_root_default_is_repo_data(monkeypatch):
    monkeypatch.delenv("CT_DATA_DIR", raising=False)
    assert paths.data_root().name == "data"


def test_bronze_dir_layout(monkeypatch, tmp_path):
    monkeypatch.setenv("CT_DATA_DIR", str(tmp_path))
    p = paths.bronze_dir("2026-12-01")
    assert p.as_posix().endswith("bronze/pokemon/tcgcsv/2026-12-01")
    assert paths.silver_dir() == tmp_path / "silver"
    assert paths.status_path() == tmp_path / "status.json"
