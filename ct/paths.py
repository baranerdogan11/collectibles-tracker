"""Data-root resolution. Everything the pipeline reads or writes lives under one root.

The root is `<repo>/data` unless the env var CT_DATA_DIR points elsewhere. The scheduled workflow
syncs this tree from and to Cloudflare R2 around each run, so code only ever touches local files.
"""
import os
from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parent.parent


def data_root() -> Path:
    env = os.environ.get("CT_DATA_DIR")
    return Path(env) if env else REPO_ROOT / "data"


def bronze_root() -> Path:
    return data_root() / "bronze" / "pokemon" / "tcgcsv"


def bronze_dir(price_date: str) -> Path:
    return bronze_root() / price_date


def silver_dir() -> Path:
    return data_root() / "silver"


def status_path() -> Path:
    return data_root() / "status.json"
