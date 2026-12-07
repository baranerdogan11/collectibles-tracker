"""One Postgres connection per request, from SUPABASE_DB_URL (tests point it at a throwaway database).

Rows come back as dicts, so a query's column names are the JSON field names.
"""
from collections.abc import Iterator
from pathlib import Path

import psycopg
from psycopg.rows import dict_row

from ct.db import db_url

QUERIES = Path(__file__).parent / "queries"


def get_conn() -> Iterator[psycopg.Connection]:
    with psycopg.connect(db_url(), autocommit=True, row_factory=dict_row) as conn:
        yield conn


def query(name: str) -> str:
    """The SQL text of api/queries/<name>.sql."""
    return (QUERIES / f"{name}.sql").read_text()
