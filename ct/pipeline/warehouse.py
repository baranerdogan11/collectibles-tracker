"""Silver layer: bronze JSON to canonical Parquet tables (see docs/SCHEMA.md).

- sets.parquet, items.parquet: rebuilt from the latest daily bronze day that has a catalogue (groups.json.gz).
- price_obs/month=YYYY-MM/data.parquet: every month touched by `dates` is rebuilt from all of that month's
  complete bronze days (daily or archive), one row per (variant_id, date). Rebuilding whole months makes
  reruns idempotent.
- variants.parquet: the distinct (variant_id, item_id, variant) across all of price_obs.
Price rows of excluded products (digital Code Cards) are dropped, using each daily day's own catalogue and the
latest catalogue for archive days. Price rows for products no longer in the catalogue (orphans) are kept,
since their history is still useful, and counted so the assertions can warn when there are many.

usage: python -m ct.pipeline.warehouse 2026-12-01 [2026-12-02 ...]   |   --all
"""
import argparse
import json
import os
from dataclasses import asdict, dataclass
from pathlib import Path

import duckdb
import pyarrow as pa
import pyarrow.parquet as pq

from ct import paths
from ct.io import read_json_gz
from ct.sources.pokemon.normalize import classify_kind, item_id, to_items, to_price_obs, to_sets

SETS_SCHEMA = pa.schema([("set_id", pa.string()), ("name", pa.string()), ("code", pa.string()),
                         ("release_date", pa.string()), ("is_supplemental", pa.bool_())])
ITEMS_SCHEMA = pa.schema([("item_id", pa.string()), ("category", pa.string()), ("kind", pa.string()),
                          ("set_id", pa.string()), ("name", pa.string()), ("number", pa.string()),
                          ("rarity", pa.string()), ("image_url", pa.string()), ("url", pa.string()),
                          ("source", pa.string()), ("source_item_id", pa.int64())])
PRICE_SCHEMA = pa.schema([("variant_id", pa.string()), ("item_id", pa.string()), ("variant", pa.string()),
                          ("date", pa.string()), ("source", pa.string()), ("currency", pa.string()),
                          ("market", pa.float64()), ("low", pa.float64()), ("mid", pa.float64()),
                          ("high", pa.float64()), ("direct_low", pa.float64())])
FLOATS = ("market", "low", "mid", "high", "direct_low")


@dataclass
class SilverReport:
    price_rows: int = 0
    orphan_rows: int = 0
    items: int = 0
    sets: int = 0
    months_rebuilt: int = 0


def _write(table: pa.Table, path: Path) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    tmp = path.with_name(path.name + ".tmp")
    pq.write_table(table, tmp)
    os.replace(tmp, path)


def complete_days() -> list[str]:
    root = paths.bronze_root()
    return sorted(p.parent.name for p in root.glob("*/_SUCCESS")) if root.exists() else []


def _latest_catalogue_day() -> str | None:
    days = [d for d in complete_days() if (paths.bronze_dir(d) / "groups.json.gz").exists()]
    return days[-1] if days else None


def _excluded(day: str) -> set[str]:
    """item_ids of products the day's catalogue classifies as excluded."""
    return {item_id(p["productId"]) for f in paths.bronze_dir(day).glob("*/products.json.gz")
            for p in read_json_gz(f) if classify_kind(p) is None}


def _build_catalogue(rep: SilverReport) -> tuple[set[str], set[str]]:
    day = _latest_catalogue_day()
    if day is None:
        return set(), set()
    d = paths.bronze_dir(day)
    sets = to_sets(read_json_gz(d / "groups.json.gz"))
    products = [p for f in sorted(d.glob("*/products.json.gz")) for p in read_json_gz(f)]
    items = list({i["item_id"]: i for i in to_items(products)}.values())
    _write(pa.Table.from_pylist(sets, schema=SETS_SCHEMA), paths.silver_dir() / "sets.parquet")
    _write(pa.Table.from_pylist(items, schema=ITEMS_SCHEMA), paths.silver_dir() / "items.parquet")
    rep.sets, rep.items = len(sets), len(items)
    return {i["item_id"] for i in items}, _excluded(day)


def _day_rows(day: str, excluded_default: set[str]) -> list[dict]:
    excluded = _excluded(day) or excluded_default
    rows: dict[str, dict] = {}
    for f in sorted(paths.bronze_dir(day).glob("*/prices.json.gz")):
        for r in to_price_obs(read_json_gz(f), day):
            if r["item_id"] in excluded:
                continue
            for k in FLOATS:
                if r[k] is not None:
                    r[k] = float(r[k])
            rows[r["variant_id"]] = r  # one row per (variant_id, date); a later file wins
    return list(rows.values())


def build_silver(dates: list[str]) -> SilverReport:
    rep = SilverReport()
    known_items, excluded = _build_catalogue(rep)
    wanted = set(dates)
    all_days = complete_days()
    for month in sorted({d[:7] for d in dates}):
        rows = []
        for day in (d for d in all_days if d.startswith(month)):
            day_rows = _day_rows(day, excluded)
            rows.extend(day_rows)
            if day in wanted:
                rep.price_rows += len(day_rows)
                rep.orphan_rows += sum(1 for r in day_rows if r["item_id"] not in known_items)
        _write(pa.Table.from_pylist(rows, schema=PRICE_SCHEMA),
               paths.silver_dir() / "price_obs" / f"month={month}" / "data.parquet")
        rep.months_rebuilt += 1
    _build_variants()
    return rep


def _build_variants() -> None:
    glob = (paths.silver_dir() / "price_obs" / "*" / "*.parquet").as_posix()
    if not list(paths.silver_dir().glob("price_obs/*/*.parquet")):
        return
    tbl = duckdb.sql(f"""
        select variant_id, any_value(item_id) item_id, any_value(variant) variant
        from read_parquet('{glob}') group by variant_id order by variant_id""").fetch_arrow_table()
    _write(tbl, paths.silver_dir() / "variants.parquet")


def silver_dates() -> set[str]:
    if not list(paths.silver_dir().glob("price_obs/*/*.parquet")):
        return set()
    glob = (paths.silver_dir() / "price_obs" / "*" / "*.parquet").as_posix()
    return {r[0] for r in duckdb.sql(f"select distinct date from read_parquet('{glob}')").fetchall()}


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("dates", nargs="*")
    ap.add_argument("--all", action="store_true", help="rebuild every month that has bronze data")
    a = ap.parse_args()
    dates = complete_days() if a.all else a.dates
    print(json.dumps(asdict(build_silver(dates))))


if __name__ == "__main__":
    main()
