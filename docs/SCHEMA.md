# Warehouse schema

Bronze is the raw TCGCSV JSON under `data/bronze/pokemon/tcgcsv/<price date>/` (gzipped, one folder per day,
`_SUCCESS` marks a complete day and says whether it came from the daily fetch or an archive). Silver is
`data/silver/` (built by `ct/pipeline/warehouse.py`), Parquet queried with DuckDB. In production both trees
live in Cloudflare R2 and are synced around each run. `ct/pipeline/assertions.py` checks the invariants below
on every run.

IDs are canonical across categories: `item_id = pokemon:tcgp:<productId>`, `variant_id = <item_id>:<subtype
slug>`, `set_id = pokemon:tcgp:<groupId>`. Prices are TCGplayer market prices in USD; a missing price is NULL.

| Table | Grain | Key | Columns |
|---|---|---|---|
| `sets.parquet` | one row per Pokémon set (TCGplayer group) in the latest catalogue | `set_id` | `name`, `code`, `release_date`, `is_supplemental` |
| `items.parquet` | one row per card or sealed product in the latest catalogue (digital code cards excluded) | `item_id` | `category`, `kind` (`single` or `sealed`), `set_id`, `name`, `number`, `rarity` (null for sealed), `image_url`, `url`, `source`, `source_item_id` |
| `variants.parquet` | one row per priced version of an item ever seen | `variant_id` | `item_id`, `variant` (Normal, Holofoil, Reverse Holofoil, 1st Edition…) |
| `price_obs/month=YYYY-MM/data.parquet` | one row per variant per price date | (`variant_id`, `date`) | `item_id`, `variant`, `source`, `currency`, `market`, `low`, `mid`, `high`, `direct_low` |

Price rows whose item is no longer in the catalogue (orphans) are kept: their history still trains the model.

## Querying

```python
import duckdb
print(duckdb.sql("""
  select i.name, p.date, p.market
  from 'data/silver/price_obs/*/*.parquet' p join 'data/silver/items.parquet' i using (item_id)
  where i.kind = 'sealed' and i.name ilike '%151 Elite Trainer Box%'
  order by p.date desc limit 10"""))
```

## Real data (full backfill, finished 2026-12-03)

| | |
|---|---|
| Price history | 2024-02-08 (first TCGCSV archive) to today, every day |
| Archive gaps | none: all 1,028 days from 2024-02-08 to 2026-12-01 loaded, `backfill_gaps.json` is empty |
| Catalogue (2026-12-02) | 222 sets, 31,827 items |
| Price rows | about 37k to 45k per day; a 120-day chunk rebuilds about 5.1M to 5.5M rows across its months |
| Orphan rows | grow the further back you go (754 in Oct to Dec 2026, about 14.7k in Oct 2024 to Feb 2025): cards dropped from the catalogue keep their history |
| Assertion warnings | `low_le_market_le_high`: about 3.5k rows where TCGplayer's market price falls outside its own low/high band. Kept as reported, flagged rather than fixed |

The backfill ran in 120-day chunks (`backfill.yml`, about 40 to 60 minutes each). TCGCSV's archive host rate
limits with HTTP 429 and R2 throttles bursts of uploads with 503; both are retried, see `ct/pipeline/backfill.py`
and the workflow.
