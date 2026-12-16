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
| `fx_rates.parquet` | one row per ECB publishing day and currency (`GBP`, `TRY`), from the first nightly run that had them | (`date`, `currency`) | `per_usd` (1 USD = `per_usd` units). Written by `ct/sources/fx.py` (Frankfurter); a weekend run rewrites Friday's rows |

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

## App database (Postgres on Supabase)

Rebuilt every night from silver and gold by `ct/publish.py` (step "Publish to the app database" in
`update.yml`). Table layout: `migrations/*.sql`, applied once each by `ct/db.py` and recorded in `schema_migrations`.
R2 stays the source of truth; Postgres holds only what the app's screens need.

| Table | One row per | Notes |
| --- | --- | --- |
| `sets`, `items` | set, card or sealed product | from the latest catalogue; `items.name` has a trigram index for fuzzy search |
| `variants` | printing priced in the last 30 days | latest `market`/`low`/`high`, plus `market_7d_ago` and `market_30d_ago` (null when that day has no price) |
| `price_series` | variant | `prices[1]` is `start_date`, then one value per day, null = no price. Full history for variants that ever reached $5, the last 365 days for the rest |
| `readings` | variant with a reading | latest night of `gold/readings` |
| `forecasts` | variant and horizon | latest night of `gold/forecasts` |
| `fx_rates` | ECB publishing day and currency | last 30 days of `silver/fx_rates.parquet`; `GET /fx` serves the latest day. A night with no rates file keeps the live rows (`fx_rates_carried_over` in the counts) |
| `publish_log` | successful publish | price date and row counts; never swapped |

How a publish stays safe: the seven tables are loaded into a `staging` schema, checked (no empty market tables, no
orphans, row counts within 5% of the live tables unless `PUBLISH_FORCE=1`; `fx_rates` is exempt, as its two rows a
day move its count by design), then swapped into `public` in one transaction.
Readers see the old night until the swap commits. At about real size (45,000 variants) the database is about 112 MB
and a publish takes about a minute.
