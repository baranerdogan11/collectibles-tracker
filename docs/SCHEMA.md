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

Real-data counts (sets, items, variants, rows, archive gaps) are filled in after the first backfill.
