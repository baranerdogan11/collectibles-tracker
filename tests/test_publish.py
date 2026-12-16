"""Publish: silver + gold Parquet into Postgres, checked, swapped all or nothing."""
import json
from datetime import date, timedelta

import pandas as pd
import pyarrow as pa
import pyarrow.parquet as pq
import pytest

from ct import db, paths, publish

TODAY = date(2026, 12, 6)


def _day(n: int) -> str:
    return (TODAY - timedelta(days=n)).isoformat()


def write_silver(variants: dict[str, tuple[str, list[float | None]]], extra_items: tuple = ()) -> None:
    """variants: variant_id -> (item_id, prices for the last len(prices) days ending TODAY; None = no price)."""
    s = paths.silver_dir()
    (s / "price_obs" / "month=2026-12").mkdir(parents=True)
    rows = []
    for vid, (iid, prices) in variants.items():
        for i, p in enumerate(prices):
            if p is not None:
                rows.append({"variant_id": vid, "item_id": iid, "variant": "Normal",
                             "date": _day(len(prices) - 1 - i), "market": p, "low": p * 0.9, "high": p * 1.1})
    pq.write_table(pa.Table.from_pylist(rows), s / "price_obs" / "month=2026-12" / "data.parquet")
    items = sorted({iid for iid, _ in variants.values()} | set(extra_items))
    pq.write_table(pa.Table.from_pylist([
        {"item_id": i, "set_id": "s1", "kind": "single", "name": f"Card {i}", "number": "1/100", "rarity": "Rare",
         "image_url": None, "url": None} for i in items if i != "gone"]), s / "items.parquet")
    pq.write_table(pa.Table.from_pylist([{"set_id": "s1", "name": "Base", "code": "BS", "release_date": "2025-01-01"}]),
                   s / "sets.parquet")


def write_gold(variant_ids: list[str]) -> None:
    g = paths.data_root() / "gold"
    (g / "readings" / f"day={TODAY}").mkdir(parents=True)
    (g / "forecasts" / f"day={TODAY}").mkdir(parents=True)
    pd.DataFrame([{"variant_id": v, "date": pd.Timestamp(TODAY), "market": 10.0, "usual_low": 8.0, "offer_low": 9.0,
                   "typical": 10.0, "usual_high": 12.0, "position": 0.5, "trend": "steady", "mom_30": 0.01,
                   "suggestion": "fair_price", "line_trend": "Steady: +1% in 30 days.", "line_position": "Middle.",
                   "line_suggestion": "Fair price.", "big_moves": json.dumps([_day(40)])} for v in variant_ids]
                 ).to_parquet(g / "readings" / f"day={TODAY}" / "data.parquet")
    pd.DataFrame([{"variant_id": v, "date": pd.Timestamp(TODAY), "horizon": h, "market": 10.0, "status": "ok",
                   "p10": -0.1, "p50": 0.0, "p90": 0.1, "price_p10": 9.05, "price_p50": 10.0, "price_p90": 11.05}
                  for v in variant_ids for h in (30, 90)]).to_parquet(g / "forecasts" / f"day={TODAY}" / "data.parquet")


def night(variants: dict, gold: list[str] = ("pricey",)) -> None:
    """Replace silver and gold with a new night's data."""
    import shutil
    for d in ("silver", "gold"):
        shutil.rmtree(paths.data_root() / d, ignore_errors=True)
    write_silver(variants)
    write_gold(list(gold))


def standard(n_days: int = 40) -> dict:
    return {"pricey": ("i1", [20.0 + i for i in range(n_days)]),
            "cheap": ("i2", [1.0] * n_days),
            "gappy": ("i3", [10.0, None, None, 12.0]),
            "stale": ("i4", [7.0] * 5 + [None] * 35),      # last price 35 days ago: not active
            "orphan": ("gone", [9.0] * 3)}                  # item no longer in the catalogue


def test_migrations_run_once(pg):
    assert db.migrate(pg) == ["001_market.sql", "002_fx.sql"]
    assert db.migrate(pg) == []


def test_publish_loads_live_variants_with_their_history(data_dir, pg):
    night(standard(), ["pricey", "cheap"])
    out = publish.run(pg)
    assert out["price_date"] == TODAY.isoformat()
    assert out["counts"] == {"sets": 1, "items": 4, "variants": 3, "price_series": 3, "readings": 2, "forecasts": 4,
                             "readings_not_listed": 0, "forecasts_not_listed": 0,
                             "fx_rates": 0, "fx_rates_carried_over": 0}
    v = {r[0]: r for r in pg.execute("select variant_id, market, market_7d_ago, market_30d_ago, last_date "
                                     "from variants")}
    assert set(v) == {"pricey", "cheap", "gappy"}
    assert v["pricey"][1:4] == (59.0, 52.0, 29.0)
    assert v["gappy"][2] is None and v["gappy"][4] == TODAY
    start, prices = pg.execute("select start_date, prices from price_series where variant_id = 'gappy'").fetchone()
    assert start == TODAY - timedelta(days=3) and prices == [10.0, None, None, 12.0]
    big = pg.execute("select big_moves, suggestion from readings where variant_id = 'pricey'").fetchone()
    assert big == ([TODAY - timedelta(days=40)], "fair_price")
    assert pg.execute("select count(*) from publish_log").fetchone()[0] == 1


def test_cheap_items_keep_one_year_pricey_items_keep_everything(data_dir, pg):
    night({"pricey": ("i1", [1.0] * 500 + [6.0]), "cheap": ("i2", [1.0] * 501)})
    publish.run(pg)
    lens = dict(pg.execute("select variant_id, cardinality(prices) from price_series"))
    assert lens == {"pricey": 501, "cheap": publish.SHORT_HISTORY_DAYS}


def test_search_finds_misspelled_names(data_dir, pg):
    night(standard())
    publish.run(pg)
    pg.execute("update items set name = 'Charizard ex' where item_id = 'i1'")
    hit = pg.execute("select item_id from items where name % 'charzard' order by similarity(name, 'charzard') desc"
                     ).fetchone()
    assert hit == ("i1",)


def test_a_big_drop_in_rows_stops_the_publish_and_keeps_yesterday(data_dir, pg):
    night(standard())
    publish.run(pg)
    before = pg.execute("select count(*) from variants").fetchone()[0]
    night({"pricey": ("i1", [21.0] * 40)})
    with pytest.raises(publish.PublishError, match="variants: 3 rows live, 1 new"):
        publish.run(pg)
    assert pg.execute("select count(*) from variants").fetchone()[0] == before
    assert pg.execute("select count(*) from pg_namespace where nspname in ('staging', 'retired')").fetchone()[0] == 0
    assert pg.execute("select count(*) from publish_log").fetchone()[0] == 1


def test_force_accepts_a_big_change(data_dir, pg):
    night(standard())
    publish.run(pg)
    night({"pricey": ("i1", [21.0] * 40)})
    assert publish.run(pg, force=True)["counts"]["variants"] == 1


def test_readings_for_unlisted_variants_are_left_out(data_dir, pg):
    """Scoring also reads variants the app doesn't list (stale, or gone from the catalogue): skip those rows."""
    night(standard(), ["pricey", "stale", "orphan", "ghost"])
    counts = publish.run(pg)["counts"]
    assert (counts["readings"], counts["readings_not_listed"]) == (1, 3)
    assert (counts["forecasts"], counts["forecasts_not_listed"]) == (2, 6)
    assert [r[0] for r in pg.execute("select variant_id from readings")] == ["pricey"]


def test_readers_keep_seeing_the_old_night_until_the_swap(data_dir, pg, monkeypatch):
    import os

    import psycopg
    night(standard())
    publish.run(pg)
    reader = psycopg.connect(os.environ["TEST_DATABASE_URL"], autocommit=True)
    seen = {}
    real_check = publish.check

    def spy(conn, counts, force=False):
        seen["during"] = reader.execute("select market from variants where variant_id = 'pricey'").fetchone()[0]
        return real_check(conn, counts, force)

    monkeypatch.setattr(publish, "check", spy)
    s = standard()
    s["pricey"] = ("i1", [100.0] * 40)
    night(s)
    publish.run(pg)
    assert seen["during"] == 59.0
    assert reader.execute("select market from variants where variant_id = 'pricey'").fetchone()[0] == 100.0
    reader.close()
