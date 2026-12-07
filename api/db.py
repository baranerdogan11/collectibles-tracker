"""One Postgres connection per request, from SUPABASE_DB_URL (tests point it at a throwaway database).

On Vercel this is Supabase's *transaction pooler* address (port 6543): many short-lived functions share a few real
connections. The pooler can't keep prepared statements between requests, so psycopg is told not to make any.
The api package imports nothing from ct/, so the deploy carries no pipeline code.

Rows come back as dicts, so a query's column names are the JSON field names.
"""
import os
from collections.abc import Iterator
from pathlib import Path

import psycopg
from psycopg.rows import dict_row

QUERIES = Path(__file__).parent / "queries"


def db_url() -> str:
    url = os.environ.get("SUPABASE_DB_URL", "").strip()
    if not url:
        raise RuntimeError("SUPABASE_DB_URL is not set")
    return url


def get_conn() -> Iterator[psycopg.Connection]:
    with psycopg.connect(db_url(), autocommit=True, row_factory=dict_row,
                         prepare_threshold=None) as conn:
        yield conn


def query(name: str) -> str:
    """The SQL text of api/queries/<name>.sql."""
    return (QUERIES / f"{name}.sql").read_text()
