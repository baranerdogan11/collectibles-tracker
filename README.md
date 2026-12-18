# collectibles-tracker

Portfolio tracker and price forecasts for collectibles, starting with Pokémon TCG (singles and sealed products).
Track what you own, see what it is worth today and how prices move, and get a "sell now or hold?" forecast.

- Architecture: [`docs/adr/ADR-001-architecture.md`](docs/adr/ADR-001-architecture.md)
- Design: [`docs/design/2026-12-02-collectibles-tracker-design.md`](docs/design/2026-12-02-collectibles-tracker-design.md)
- Warehouse schema: [`docs/SCHEMA.md`](docs/SCHEMA.md)

Data: daily TCGplayer prices for every Pokémon card and sealed product since 2024-02-08 (via TCGCSV), with no
missing days, refreshed every day by `update.yml`. Counts are in [`docs/SCHEMA.md`](docs/SCHEMA.md#real-data-full-backfill-finished-2026-12-03).

## Develop

```bash
python3.12 -m venv .venv && . .venv/bin/activate
pip install -r requirements-pipeline.txt -r requirements-dev.txt
ruff check . && pytest -q
```

Pipeline data lives under `data/` (git-ignored); set `CT_DATA_DIR` to put it elsewhere.

## The app

The installable web app (Home, Search, Item detail, Movers, Settings; English and Turkish; USD, GBP, TRY) is in
[`web/`](web/). **Live app: <https://collectibles-tracker-app.vercel.app>** (install it from your phone's browser menu).
Live API: <https://collectibles-tracker-alpha.vercel.app/health>. Deploy steps: [`docs/DEPLOY.md`](docs/DEPLOY.md#3-vercel-the-app).

```bash
cd web && npm ci
npm run dev                      # http://localhost:3000, reading the live API
npm run lint && npm run typecheck && npm test && npm run build && npm run e2e
```

Deploying: [`docs/DEPLOY.md`](docs/DEPLOY.md) (Supabase database, API and app on Vercel).
