# ADR-001: Foundation architecture for the collectibles value tracker

**Status:** Proposed
**Date:** 2026-12-02
**Deciders:** Baran

## Context

**Product (agreed in the brainstorm):** a portfolio app for Pokémon collectibles. It shows what your singles and sealed products are worth, how prices move, and a "sell now or hold?" forecast. Tracking is free. A $5 to $10 monthly tier unlocks forecasts and alerts, aimed first at sealed products and the most wanted cards. It's mobile first with a desktop version, built for the US, UK and Türkiye, and adds categories one at a time (sneakers likely next).

**Forces at play:**

- **Builder:** one person, 2 to 3 hours a day. Strong in Python, SQL, DuckDB, FastAPI, GitHub Actions and ML. No mobile-native experience.
- **Proven pattern:** Euroleague Player Lab and NBA Player Lab already use a pattern that works. Their data flows through raw, cleaned and published layers. DuckDB and Parquet do the storage, GitHub Actions run the jobs, and quality gates (`checks.py`, `warehouse_tests.py` SQL assertions, `drift.py`) stop bad builds. The ML side has a model card, a model registry and a monitoring page. The API is FastAPI, and the site is a PWA tested with Playwright on phone and desktop, in English and Turkish.
- **What's new compared with the Player Labs:** they're static sites where everyone sees the same data. This app has per-user state (accounts, portfolios, alerts) and money (subscriptions). That means it needs a database, authentication and an API that writes data. A static site alone can't do it.
- **Data:** TCGCSV (tcgcsv.com) mirrors TCGplayer's catalogue and market prices for every Pokémon card **and** sealed product. It updates daily around 20:00 UTC and is free with no key. It also keeps **daily price archives back to 8 Feb 2024** (each day is about 2 to 4 MB compressed and covers all games), so there's roughly 2.8 years of training history from day one. It has no per-condition prices, no SLA and no published licence.
- **Cost:** free tiers until there are paying users.

## Decision

**Option A: a batch data pipeline in your Player Lab style, plus Postgres, a FastAPI API and a Next.js PWA.** Market data and forecasts are computed once a day in batch. Live requests only read precomputed results and handle per-user writes.

```
                      ┌──────────── GitHub Actions (cron, daily ~20:45 UTC) ─────────────┐
 TCGCSV daily ──► fetch ──► bronze (raw JSON, R2) ──► gate ──► silver (Parquet, R2) ──► SQL assertions
 TCGCSV archive ─► backfill (once)                                   │
                                                                     ▼
                                     forecast scoring (nightly) ◄── model (retrained weekly, registry + card)
                                                                     │
                                                       gold: publish serving tables to Postgres
                                                                     │  + evaluate alerts → Web Push / email
                                                                     ▼
 Next.js PWA (Vercel) ──HTTPS + JWT──► FastAPI (Vercel Python) ──► Postgres (Supabase: DB + Auth)
        ▲                                         │
        └── Supabase Auth (email link, Google) ───┘         Stripe Checkout + webhook (phase 2)
```

### Components

| # | Component | What it does | Tech |
|---|-----------|--------------|------|
| 1 | **Ingestion** | Daily fetch of Pokémon groups, products and prices. A one-off backfill from the archives back to 2024-02-08. | Python, `requests`, GitHub Actions cron (several slots, Player Lab style) |
| 2 | **Warehouse** | Bronze is the raw JSON (gzipped). Silver is Parquet tables: `sets`, `products`, `prices_daily` (partitioned by month). Raw-feed gate plus SQL assertions plus a drift check. A failed run leaves yesterday's data live and opens a GitHub issue after two failures. | DuckDB, Parquet on **Cloudflare R2** (free 10 GB, S3 API, DuckDB reads it directly) |
| 3 | **Forecasting** | One gradient-boosted **quantile** model across all items predicts the 30- and 90-day log return (p10/p50/p90). It's backtested over time against no-change and momentum baselines. Model card, registry and a public accuracy page. Retrained weekly, scored nightly. | LightGBM or XGBoost, scikit-learn, joblib |
| 4 | **Serving DB** | Catalogue, latest prices, recent history, forecasts, users, portfolios, alerts, subscriptions. | **Supabase Postgres** (free 500 MB) with SQL migrations in the repo |
| 5 | **API** | Search, item detail, price history, movers, portfolio CRUD, alerts CRUD, forecasts (entitlement-checked). Verifies Supabase JWTs. Structured JSON logs, contract tests. | **FastAPI** on Vercel Python functions |
| 6 | **App** | Installable PWA for phone and desktop. EN and TR from day one. USD, GBP or TRY display. Light and dark modes. | **Next.js** (React and TypeScript), on Vercel. Capacitor wrapper for the App Store and Play Store later |
| 7 | **Auth** | Email magic link plus Google sign-in (Apple sign-in once wrapped for iOS). | Supabase Auth |
| 8 | **Alerts** | Nightly, after prices land: evaluate each user's rules (price above or below, forecast flips to SELL) and send. | Web Push (VAPID) plus email via Resend |
| 9 | **Payments** (phase 2) | Stripe Checkout and Customer Portal. A webhook writes `subscriptions`, and the API reads entitlements from it. | Stripe |
| 10 | **Quality** | Ruff, pytest, SQL assertions, drift check, API contract tests. Playwright at 390 and 1280 px, EN and TR, light and dark. CI must pass before deploy. | GitHub Actions, as in the Player Labs |

### Built for more categories from the start

Every category is a **source adapter** that emits one shared shape. Adding sneakers then means writing a new adapter, not rebuilding the app.

- `item`: `item_id`, `category` (pokemon, sneakers…), `kind` (single, sealed, sneaker), `set_or_line`, `name`, `number`, `rarity`, `release_date`, `image_url`, `source_ids`
- `variant`: `item_id`, `variant` (Pokémon: Normal or Holofoil or Reverse Holofoil; sneakers: size; later: condition or grade)
- `price_obs`: `variant_id`, `date`, `source`, `currency`, `price_type` (market, low, mid, last_sale), `price`

### Serving-data size (why history lives in Parquet, not Postgres)

Pokémon on TCGplayer is on the order of tens of thousands of priced variants (to be measured in the backfill). A full daily history is millions of rows a year, which would quickly fill the 500 MB free Postgres. So:

- **R2 Parquet** keeps the full history and is used for training and backtests.
- **Postgres** keeps the latest price, daily history for the last 180 days, weekly points before that, and the current forecasts.

## Options considered

### Option A: batch pipeline, Postgres, FastAPI and a Next.js PWA (recommended)

| Dimension | Assessment |
|-----------|------------|
| Complexity | Medium. Four moving parts, but the pipeline half is your existing pattern |
| Cost | $0 at the start (GitHub Actions, R2, Supabase and Vercel free tiers), plus about $12 a year for a domain |
| Scalability | Good. Reads are precomputed, and the API is stateless. Thousands of users fit on free and hobby tiers |
| Team familiarity | High for the pipeline, model and API. Low for React, which I write while you review |

**Pros:** reuses your proven pipeline, quality gates and ML ops (a strong CV story: "data platform plus ML plus product"). Python owns all business logic. Clean seams to add categories, Stripe and app-store wrapping.
**Cons:** two languages (Python and TypeScript). The API is one more service to run compared with B.

### Option B: Supabase-centric, with no custom API

The app talks to Supabase directly. Row-level security protects user rows, and Python only runs the pipeline and the forecasts.

| Dimension | Assessment |
|-----------|------------|
| Complexity | Low to start |
| Cost | $0 |
| Scalability | Good |
| Team familiarity | Medium. Logic moves into SQL policies and the TypeScript client |

**Pros:** fewer moving parts, quickest first screen.
**Cons:** entitlement checks for paid forecasts and per-user rules end up spread across RLS policies and client code, which are harder to test. Your backend strength is less visible. Later paid data APIs for sneakers need a server anyway, so a FastAPI layer arrives eventually.

### Option C: the Player Lab static pattern only

A static site on GitHub Pages, with portfolios kept in the browser.

| Dimension | Assessment |
|-----------|------------|
| Complexity | Lowest |
| Cost | $0 |
| Scalability | Excellent for reads |
| Team familiarity | Highest |

**Pros:** you could ship in days.
**Cons:** no accounts, no sync between phone and desktop, no alerts and no payments. **It can't make money**, so it's ruled out for the product. It's still the right shape for a public "Pokémon market" SEO page later.

### Sub-decision: what the app is built with

- **Next.js PWA (recommended):** many screens, signed-in state and charts are what React is good at. It's the most common app stack on CVs and job ads, and Capacitor can wrap it for the stores.
- **Vanilla JS template (as in the Player Labs):** familiar and no build step. It gets painful with auth, forms and many screens.
- **Streamlit:** fastest for you, but it isn't installable, is weak on mobile and can't be wrapped for the stores. Ruled out.

## Trade-off analysis

The deciding question is **where per-user state and paid-tier logic live**. A puts them in FastAPI, where you can write pytest tests and they look like your past work. B puts them in database policies and client code, which saves a service early but costs more later. C has nowhere to put them. A's extra service is small, a few hundred lines at MVP, and the batch half is copied in spirit from a pipeline you have already run in production for months.

## Consequences

- **Easier:** adding categories (one new adapter), proving forecast quality (backtests and a public accuracy page), adding Stripe (one webhook plus an entitlement check), and wrapping for the stores (Capacitor).
- **Harder:** two deploy targets (Vercel for the app, Vercel Python for the API) and the TypeScript side.
- **To revisit:**
  1. **Data licence.** TCGCSV has no published licence and relays TCGplayer data. Before charging money, confirm terms or move to a licensed feed. Options include TCGplayer's affiliate or partner API, or paid aggregators like TickerMint or PokemonPriceTracker. The adapter layer keeps that change cheap.
  2. **App-store payments.** Once wrapped for iOS and Android, digital subscriptions sold in the app must go through Apple and Google in-app purchase (RevenueCat would sit in front). The web stays on Stripe.
  3. **Cardmarket (EUR) prices** for UK and EU collectors, as a second Pokémon source.
  4. **Supabase free tier** pauses after a week of inactivity. Daily pipeline writes keep it awake, and the paid plan is $25 a month when users justify it.

## Proposed repository layout

```
<app-name>/
  pipeline/            fetch.py, backfill.py, checks.py, warehouse.py, warehouse_tests.py, drift.py, publish.py, alerts.py
  sources/pokemon/     TCGCSV adapter (fetch + normalise to item/variant/price_obs)
  model/               features.py, train.py, backtest.py, score.py, monitor.py, registry.json, model_card.json
  api/                 FastAPI app: routers/, auth.py, entitlements.py, db.py; tests/
  web/                 Next.js PWA (EN/TR, currency switch, light/dark)
  db/migrations/       numbered SQL files
  docs/adr/            this file and later decisions; docs/SCHEMA.md
  tests/               pipeline + model tests; e2e/ (Playwright)
  .github/workflows/   update.yml (daily), retrain.yml (weekly), test.yml (CI + deploy)
```

## Action items (become the implementation plan after approval)

1. [ ] Create the GitHub repo (private to start) with this layout, CI (Ruff, pytest) and ADRs.
2. [ ] Feature 1, **data foundation:** TCGCSV adapter, archive backfill, bronze and silver on R2, gates and assertions, daily workflow.
3. [ ] Feature 2, **forecast v1:** features, quantile model, backtest against baselines, model card and registry.
4. [ ] Feature 3, **API and DB:** Supabase project, migrations, publish step, FastAPI read endpoints.
5. [ ] Feature 4, **app shell:** Next.js PWA with search, item page and price chart, EN and TR, currency switch.
6. [ ] Feature 5, **accounts and portfolio:** sign-in, add holdings, portfolio value and P&L, the movers feed.
7. [ ] Feature 6, **alerts:** rules, nightly evaluation, Web Push and email.
8. [ ] Feature 7, **paid tier:** Stripe, entitlements, forecast lock and unlock.
9. [ ] Launch prep: domain, analytics, accuracy page, store wrapping (later).

Each feature runs the cycle you asked for: plan, brainstorm, implement, test.
