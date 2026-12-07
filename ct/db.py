"""Postgres (Supabase) connection and migrations.

The connection string comes from the env var SUPABASE_DB_URL (a GitHub secret, never in the repo).
Migrations are the numbered .sql files in migrations/. Each one runs once, inside a transaction, and is recorded
in the table schema_migrations, so running `migrate` again only applies new files. The database can always be
rebuilt from scratch by running them all in order.

usage: python -m ct.db      apply new migrations
"""
import os

import psycopg

from ct import paths

MIGRATIONS_DIR = paths.REPO_ROOT / "migrations"


def db_url() -> str:
    url = os.environ.get("SUPABASE_DB_URL", "").strip()
    if not url:
        raise RuntimeError("SUPABASE_DB_URL is not set")
    return url


def connect(url: str | None = None) -> psycopg.Connection:
    return psycopg.connect(url or db_url(), autocommit=True)


def migrate(conn: psycopg.Connection) -> list[str]:
    """Apply every migration file not yet recorded. Returns the names applied, in order."""
    with conn.transaction():
        conn.execute("create table if not exists schema_migrations "
                     "(name text primary key, applied_at timestamptz not null default now())")
    done = {r[0] for r in conn.execute("select name from schema_migrations")}
    applied = []
    for f in sorted(MIGRATIONS_DIR.glob("*.sql")):
        if f.name in done:
            continue
        with conn.transaction():
            conn.execute(f.read_text())
            conn.execute("insert into schema_migrations (name) values (%s)", (f.name,))
        applied.append(f.name)
    return applied


def main() -> None:
    with connect() as conn:
        print({"applied": migrate(conn)})


if __name__ == "__main__":
    main()
