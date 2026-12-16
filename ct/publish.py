"""Nightly publish: copy the latest market data from silver and gold into Postgres, all or nothing.

1. migrate          apply any new migrations (ct/db.py)
2. build            DuckDB reads silver Parquet and the latest gold readings/forecasts
3. load             fresh copies of the seven tables in the `staging` schema, filled with COPY (Postgres's bulk load)
4. check            row counts within MAX_CHANGE of the live tables (not fx_rates), no orphans, no empty prices
5. swap             one transaction moves the live tables out and the staging tables in, then drops the old ones

The app keeps reading yesterday's tables until the swap commits; a failure at any step leaves them untouched.
Variants: priced in the last ACTIVE_DAYS days and belonging to an item in the catalogue. Chart history: everything
since the first price for variants that ever reached FULL_HISTORY_MIN_PRICE, the last SHORT_HISTORY_DAYS days for
the rest. Exchange rates: the last FX_DAYS days of silver/fx_rates.parquet (ct/sources/fx.py); a night with no
rates file keeps the live rates. Every night's full data stays in R2; Postgres holds only what screens need.

usage: python -m ct.publish     (exit 1 when the publish failed; set PUBLISH_FORCE=1 to accept a big count change)
"""
import json
import os
import sys
from pathlib import Path

import duckdb
import pandas as pd
import psycopg

from ct import db, paths

TABLES = ["sets", "items", "variants", "price_series", "readings", "forecasts", "fx_rates"]
ACTIVE_DAYS = 30
FULL_HISTORY_MIN_PRICE = 5.0
SHORT_HISTORY_DAYS = 365
MAX_CHANGE = 0.05          # a table whose row count moves more than 5% since last night stops the publish
NO_CHANGE_CHECK = {"fx_rates"}  # two rows a working day: its count moves by design, so MAX_CHANGE would trip
FX_DAYS = 30
BATCH = 5000
DUCKDB_MEMORY = "2GB"
SERIES_PARTS = 8


class PublishError(RuntimeError):
    pass


# ---------- 2. build (DuckDB over Parquet) ----------

def _obs() -> str:
    return (paths.silver_dir() / "price_obs/*/*.parquet").as_posix()


def _silver(name: str) -> str:
    return (paths.silver_dir() / f"{name}.parquet").as_posix()


def _fx_query() -> list[str]:
    """The last FX_DAYS days of exchange rates, or no query at all before the first rates arrive."""
    f = paths.silver_dir() / "fx_rates.parquet"
    if not f.exists():
        return []
    fx = f"(select cast(date as date) d, currency, per_usd from read_parquet('{f.as_posix()}'))"
    return [f"select d, currency, per_usd from {fx} where d > (select max(d) from {fx}) - {FX_DAYS} "
            f"order by d, currency"]


def build_queries() -> dict[str, list[str]]:
    """SELECTs per table, column order = the COPY column order. The price history is built in SERIES_PARTS
    slices of the variants (by a hash of the id), so DuckDB holds only a slice of the daily rows at a time."""
    obs = f"(select variant_id, item_id, variant, cast(date as date) d, market, low, high " \
          f"from read_parquet('{_obs()}') where market is not null and market > 0)"
    live = f"""
        with o as {obs},
             today as (select max(d) t from o),
             last as (select variant_id, any_value(item_id) item_id, any_value(variant) variant, max(d) last_date,
                             min(d) first_date, max(market) top,
                             arg_max(market, d) market, arg_max(low, d) low, arg_max(high, d) high
                      from o group by 1)
        select l.* from last l, today
        where l.last_date > today.t - {ACTIVE_DAYS}
          and l.item_id in (select item_id from read_parquet('{_silver("items")}'))"""
    series = f"""
            with o as (select * from {obs} where hash(variant_id) % {SERIES_PARTS} = {{part}}),
                 v as (select * from ({live}) where hash(variant_id) % {SERIES_PARTS} = {{part}}),
                 s as (select variant_id, last_date,
                              case when top >= {FULL_HISTORY_MIN_PRICE} then first_date
                                   else greatest(first_date, last_date - {SHORT_HISTORY_DAYS - 1}) end start_date
                       from v),
                 days as (select variant_id, start_date, cast(unnest(generate_series(start_date, last_date,
                                 interval 1 day)) as date) d from s)
            select days.variant_id, days.start_date,
                   list(round(o.market, 2) order by days.d) prices
            from days left join o on o.variant_id = days.variant_id and o.d = days.d
            group by days.variant_id, days.start_date"""
    return {
        "sets": [f"select set_id, name, code, cast(nullif(release_date, '') as date) "
                f"from read_parquet('{_silver('sets')}') order by set_id"],
        "items": [f"select item_id, set_id, kind, name, number, rarity, image_url, url "
                 f"from read_parquet('{_silver('items')}') order by item_id"],
        "variants": [f"""
            with o as {obs}, v as ({live})
            select v.variant_id, v.item_id, v.variant, v.last_date, v.market, v.low, v.high,
                   o7.market, o30.market
            from v
            left join o o7 on o7.variant_id = v.variant_id and o7.d = v.last_date - 7
            left join o o30 on o30.variant_id = v.variant_id and o30.d = v.last_date - 30
            order by v.variant_id"""],
        "price_series": [series.format(part=i) for i in range(SERIES_PARTS)],
        "fx_rates": _fx_query(),
    }


def latest_gold(table: str) -> Path | None:
    days = sorted((paths.data_root() / "gold" / table).glob("day=*/data.parquet"))
    return days[-1] if days else None


READING_COLS = ["variant_id", "date", "market", "usual_low", "offer_low", "typical", "usual_high", "position",
                "trend", "mom_30", "suggestion", "line_trend", "line_position", "line_suggestion", "big_moves"]
FORECAST_COLS = ["variant_id", "horizon", "date", "status", "p10", "p50", "p90", "price_p10", "price_p50",
                 "price_p90"]


def _none(v):
    return None if v is None or (isinstance(v, float) and pd.isna(v)) or v is pd.NaT else v


def gold_rows(table: str, cols: list[str]) -> list[tuple]:
    f = latest_gold(table)
    if f is None:
        return []
    df = pd.read_parquet(f)
    df["date"] = pd.to_datetime(df["date"]).dt.date
    if "big_moves" in df:
        df["big_moves"] = df["big_moves"].apply(lambda s: json.loads(s) if isinstance(s, str) else list(s or []))
    return [tuple(_none(v) for v in row) for row in df[cols].itertuples(index=False, name=None)]


# ---------- 3. load ----------

def make_staging(conn: psycopg.Connection) -> None:
    conn.execute("drop schema if exists staging cascade")
    conn.execute("create schema staging")
    for t in TABLES:
        conn.execute(f"create table staging.{t} (like public.{t} including all)")


def copy_rows(conn: psycopg.Connection, table: str, rows) -> int:
    """COPY an iterable of tuples into staging.<table>. Returns the row count."""
    n = 0
    with conn.cursor().copy(f"copy staging.{table} from stdin") as cp:
        for row in rows:
            cp.write_row(row)
            n += 1
    return n


def _duck_rows(con: duckdb.DuckDBPyConnection, sql: str):
    con.execute(sql)
    while batch := con.fetchmany(BATCH):
        yield from batch


def load(conn: psycopg.Connection) -> dict[str, int]:
    counts = {}
    con = duckdb.connect()
    # DuckDB would otherwise take up to 80% of the runner's memory; with a cap it spills to disk instead
    con.execute(f"set memory_limit = '{DUCKDB_MEMORY}'")
    con.execute("set preserve_insertion_order = false")
    for t, sqls in build_queries().items():
        counts[t] = copy_rows(conn, t, (row for sql in sqls for row in _duck_rows(con, sql)))
    counts["readings"] = copy_rows(conn, "readings", gold_rows("readings", READING_COLS))
    counts["forecasts"] = copy_rows(conn, "forecasts", gold_rows("forecasts", FORECAST_COLS))
    # Scoring looks back further than ACTIVE_DAYS, so it also reads variants the app no longer lists (no price for
    # a month, or an item gone from the catalogue). Their readings and forecasts have no screen: leave them out.
    for t in ("readings", "forecasts"):
        dropped = conn.execute(f"delete from staging.{t} x where not exists "
                               f"(select 1 from staging.variants v where v.variant_id = x.variant_id)").rowcount
        counts[t] -= dropped
        counts[f"{t}_not_listed"] = dropped
    # Exchange rates come from a different source (Frankfurter) than prices. When none arrived at all, keep the
    # live ones rather than leave the app without rates; /fx reports their date, so they never pass for new.
    carried = 0
    if counts["fx_rates"] == 0:
        carried = conn.execute("insert into staging.fx_rates select * from public.fx_rates").rowcount
        counts["fx_rates"] = carried
    counts["fx_rates_carried_over"] = carried
    return counts


# ---------- 4. check ----------

def check(conn: psycopg.Connection, counts: dict[str, int], force: bool = False) -> list[str]:
    """Problems that stop the publish. Empty list = safe to swap."""
    problems = []
    for t in ("sets", "items", "variants", "price_series", "readings"):
        if counts[t] == 0:
            problems.append(f"{t}: no rows")
    missing = "select count(*) from staging.{a} x where not exists " \
              "(select 1 from staging.{b} y where y.{key} = x.{key})"
    orphans = {
        "variants without an item": missing.format(a="variants", b="items", key="item_id"),
        "series without a variant": missing.format(a="price_series", b="variants", key="variant_id"),
        "variants without a series": missing.format(a="variants", b="price_series", key="variant_id"),
        "readings without a variant": missing.format(a="readings", b="variants", key="variant_id"),
        "forecasts without a variant": missing.format(a="forecasts", b="variants", key="variant_id"),
    }
    for what, sql in orphans.items():
        n = conn.execute(sql).fetchone()[0]
        if n:
            problems.append(f"{n} {what}")
    if not force:
        for t in (t for t in TABLES if t not in NO_CHANGE_CHECK):
            live = conn.execute(f"select count(*) from public.{t}").fetchone()[0]
            if live and abs(counts[t] - live) / live > MAX_CHANGE:
                problems.append(f"{t}: {live} rows live, {counts[t]} new (more than {MAX_CHANGE:.0%} change)")
    return problems


# ---------- 5. swap ----------

def swap(conn: psycopg.Connection, price_date: str, counts: dict[str, int]) -> None:
    with conn.transaction():
        conn.execute("drop schema if exists retired cascade")
        conn.execute("create schema retired")
        for t in TABLES:
            conn.execute(f"alter table public.{t} set schema retired")
            conn.execute(f"alter table staging.{t} set schema public")
        conn.execute("drop schema retired cascade")
        conn.execute("drop schema staging cascade")
        conn.execute("insert into publish_log (price_date, counts) values (%s, %s)",
                     (price_date, json.dumps(counts)))


def sizes(conn: psycopg.Connection) -> dict[str, str]:
    rows = conn.execute("select relname, pg_size_pretty(pg_total_relation_size(c.oid)) from pg_class c "
                        "join pg_namespace n on n.oid = c.relnamespace "
                        "where n.nspname = 'public' and c.relname = any(%s)", (TABLES,)).fetchall()
    total = conn.execute("select pg_size_pretty(pg_database_size(current_database()))").fetchone()[0]
    return {**dict(rows), "database": total}


def run(conn: psycopg.Connection, force: bool = False) -> dict:
    # Supabase stops any statement after 2 minutes by default. The COPY of the price history streams while DuckDB
    # builds it, which takes longer, so this batch job turns that limit off for its own session only.
    conn.execute("set statement_timeout = 0")
    db.migrate(conn)
    price_date = str(duckdb.sql(f"select max(cast(date as date)) from read_parquet('{_obs()}')").fetchone()[0])
    try:
        with conn.transaction():
            make_staging(conn)
        with conn.transaction():
            counts = load(conn)
        problems = check(conn, counts, force)
        if problems:
            raise PublishError("; ".join(problems))
        swap(conn, price_date, counts)
    except Exception:
        with conn.transaction():
            conn.execute("drop schema if exists staging cascade")
        raise
    return {"price_date": price_date, "counts": counts, "sizes": sizes(conn)}


def main() -> None:
    try:
        with db.connect() as conn:
            print(json.dumps(run(conn, force=os.environ.get("PUBLISH_FORCE") == "1"), indent=1))
    except PublishError as e:
        print(f"publish stopped, yesterday's data stays live: {e}", file=sys.stderr)
        sys.exit(1)


if __name__ == "__main__":
    main()
