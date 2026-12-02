# Collectibles value tracker: design

**Date:** 2026-12-02 · **Owner:** Baran · **Status:** Draft for approval
**Architecture:** [ADR-001](../adr/ADR-001-architecture.md) (approved 2026-12-02, Option A)

## 1. Intent and the why

Baran wants an app that (a) earns money through a subscription and (b) is the centrepiece of their CV: a real product with a production data pipeline and honest ML forecasting, built to the same standard as Euroleague and NBA Player Lab.

The product works like a stock portfolio for collectibles. Users add what they own, see what it's worth today, how prices have moved, and get a "sell now or hold?" forecast plus price alerts. It starts with **Pokémon TCG** (singles and sealed products) because free, clean daily price data with about 3 years of history exists. Further categories are added one at a time, sneakers most likely next. Baran believes sneaker and card collectors open an app like this every day, because collecting is a dynamic market.

## 2. Users and markets

- **Single-card collectors:** hundreds of cards, mostly cheap, a few valuable. They want "what's my collection worth, which few should I sell?"
- **Sealed-product investors:** fewer items ($100 to $1,000+ each), held for years, think like stock investors. **Primary paying audience.**
- **Markets:** US, UK, Türkiye. The app is not country-specific. Languages are English and Turkish. Display currencies are USD, GBP and TRY.

## 3. Goals, non-goals, anti-goals

**Goals (MVP)**
1. Search the full Pokémon catalogue (cards and sealed) and add holdings with quantity, purchase price, purchase date and variant.
2. Portfolio view: total value, change today, this week and since purchase, and P&L per holding and overall, in the chosen currency.
3. Item page: current market price, price chart (1M, 3M, 1Y, All), basic stats.
4. Daily "biggest movers" feed (free), the reason to open the app daily.
5. Paid: 30- and 90-day forecast range plus a plain verdict (HOLD, SELL or BUY-signal wording TBD) with a confidence level, for eligible items.
6. Paid: price alerts (above or below a threshold, or forecast verdict changes) via push and email.
7. Subscription billing ($5 to $10 a month; exact price TBD at launch).
8. Public **forecast accuracy** page (backtest and live track record). It builds trust and is a CV artefact.

**Non-goals (MVP)**
- Camera card scanning (later feature).
- Per-condition or graded (PSA, CGC) prices. The source has no condition split, so the app values cards at TCGplayer market price.
- Buying or selling inside the app, marketplace features, social features.
- Cardmarket (EUR) prices. UK and EU prices come later as a second source.
- Native iOS or Android builds. It's a PWA first, with Capacitor wrapping later.
- Sneakers or any second category. The data model must allow it, but nothing is built for it.

**Anti-goals (failure even if it "works")**
- Forecasts presented as financial advice, or with false confidence. The app always shows ranges, confidence and the track record, plus a "not financial advice" note.
- A pipeline that silently publishes bad or stale prices. Gates must block publishing, as in the Player Labs.
- Forecasts that don't beat simple baselines. In that case they aren't sold.
- A paid wall that hides basic portfolio value. Tracking stays free.

## 4. Constraints

- One builder, 2 to 3 hours a day. Claude writes most code, Baran reviews and drives.
- Free tiers until revenue: GitHub Actions, Cloudflare R2, Supabase, Vercel (Baran has an account).
- Data source: TCGCSV (daily around 20:00 UTC, archives from 2024-02-08). **No published licence.** Fine for building and beta. Before charging money, confirm terms or switch to a licensed feed (see §9).
- Stack per ADR-001: Python (pipeline, model, FastAPI), Postgres (Supabase, including Auth), Next.js PWA, Stripe.

## 5. Approaches (decided)

| Option | Summary | Verdict |
|---|---|---|
| **A** | Player-Lab-style batch pipeline (R2 Parquet) + Supabase Postgres/Auth + FastAPI on Vercel + Next.js PWA | **Chosen by Baran 2026-12-02.** Reuses the proven pipeline and ML ops, and keeps paid-tier logic in testable Python |
| B | Supabase-centric, no custom API | Rejected: paid logic spread across database rules and client code, and a server is needed later anyway |
| C | Static site only, portfolios in the browser | Rejected: no accounts, sync, alerts or payments, so it can't make money |

Front end: **Next.js** (chosen over the vanilla JS template and Streamlit) for many screens, auth, store wrapping and CV value.

## 6. How it works (decided parts)

### 6.1 Data pipeline (daily)
- Runs on a GitHub Actions cron after 20:00 UTC, with several slots and a "did today's run already happen?" check, as in the Player Labs.
- **Fetch:** Pokémon (TCGplayer category 3) groups → products → prices from TCGCSV. Send an identifiable User-Agent and sleep about 0.25 s between requests, per their FAQ.
- **Backfill (one-off job):** daily archives from 2024-02-08 to today. Extract Pokémon only and keep each raw archive once (immutable).
- **Bronze:** raw JSON as fetched (gzipped) on R2, keyed by date.
- **Gate:** raw-feed checks (non-empty groups, product and price counts within expected bands of yesterday, schema present).
- **Silver (Parquet on R2):** `items`, `variants`, `sets`, `price_obs` (partitioned by month). Canonical, multi-category shape:
  - `item`: `item_id`, `category`, `kind` (single, sealed), `set_id`, `name`, `number`, `rarity`, `release_date`, `image_url`, `source`, `source_item_id`
  - `variant`: `variant_id`, `item_id`, `variant` (Normal, Holofoil, Reverse Holofoil, 1st Edition…)
  - `price_obs`: `variant_id`, `date`, `source`, `currency`, `market`, `low`, `mid`, `high`
- **Assertions (SQL, DuckDB):** key uniqueness, referential integrity, non-negative prices, `low ≤ market ≤ high` where present (warning if violated), today's coverage against yesterday's.
- **Drift check:** a share of items whose price moved more than X% beyond normal stops the run (catches feed glitches). Thresholds are set from the backfill's empirical distribution.
- **Publish (gold) to Postgres:** catalogue, latest price, daily history for the last 180 days plus weekly points before that, forecasts, movers.
- **On failure:** yesterday's data stays live, `status.json` records the verdict, and two consecutive failures open a GitHub issue.

### 6.2 Forecasting
- **Target:** log return of market price at +30 and +90 days, per variant.
- **Model:** one global gradient-boosted model with **quantile** outputs (p10, p50, p90), LightGBM or XGBoost.
- **Features (starting set):** price lags and returns (7, 30, 90 d), volatility, distance from the 90-day high and low, days since set release, kind (single or sealed), rarity, set-level and category-level index returns, low/mid/high spread (a liquidity proxy).
- **Validation:** time-based rolling-origin backtest. Must beat **no-change** and **momentum** baselines on pinball loss and calibration (do the p10 to p90 bands cover about 80%?), reported in a model card. If it doesn't beat the baselines, the forecast isn't shipped for that segment.
- **Eligibility:** forecasts are shown only for variants with at least 120 days of history and a minimum price of $5. Other items show "not enough data".
- **Verdict mapping:** derived from p50 and the band (for example HOLD when p50 > +3% and p10 > −10%). Exact thresholds are set from the backtest.
- **Ops:** weekly retrain, nightly scoring, `registry.json` and `model_card.json`, a monitor that compares live predictions with realised prices and feeds the public accuracy page.

### 6.3 API (FastAPI on Vercel)
- Public: `GET /search`, `GET /items/{id}`, `GET /items/{id}/history`, `GET /movers`.
- Signed-in: portfolio CRUD (`/portfolio`, `/holdings`), alert CRUD (`/alerts`), `/me`.
- Paid: `GET /items/{id}/forecast` and forecast fields on portfolio rows. Free users get a locked placeholder.
- Auth: verify Supabase JWT. Entitlement read from `subscriptions`.
- Structured JSON request logs, contract tests in CI.

### 6.4 App (Next.js PWA)
- Screens: Home/Portfolio, Search, Item detail, Movers, Alerts, Settings (currency, language, theme, account, subscription), Accuracy (public).
- Installable (manifest and service worker). Works from 390 px phone to desktop.
- EN and TR strings from day one. Currency conversion uses a daily FX rate stored by the pipeline (source left to the builder, it just needs to be free and daily).
- Home sketch:
```
My collection         $4,820  ▲ 2.3% this week
Evolving Skies Booster Box   $812   ▲ 4%  HOLD 🔒
Charizard ex 199/165         $96    ▼ 3%  SELL? 🔒
151 Elite Trainer Box        $118   ▲ 1%  HOLD 🔒
Today's biggest movers →
```

### 6.5 Alerts
After the nightly publish, evaluate each user's rules and send Web Push (VAPID) and/or email (Resend). At most one digest per user per day in the MVP.

### 6.6 Payments (later feature)
Stripe Checkout plus Customer Portal. A webhook updates `subscriptions`. Store wrapping later requires Apple and Google in-app purchase (RevenueCat), which is out of MVP scope.

### 6.7 Quality bar (mirrors the Player Labs)
Ruff, pytest, SQL assertions, drift check, API contract tests, Playwright e2e at 390 and 1280 px in EN and TR, light and dark. CI must pass before any deploy.

## 7. Build order (each feature: plan → brainstorm → implement → test)

1. Repo and CI skeleton.
2. **Data foundation:** adapter, backfill, bronze and silver, gates, daily workflow.
3. **Forecast v1:** features, model, backtest, model card. Go/no-go per segment.
4. **DB and API:** Supabase, migrations, publish step, read endpoints.
5. **App shell:** search, item page, chart, i18n, currency.
6. **Accounts and portfolio:** auth, holdings, P&L, movers.
7. **Alerts.**
8. **Paid tier:** Stripe, entitlements, forecast unlock.
9. **Launch prep:** domain, analytics, accuracy page, licence resolution.

## 8. Left to the builder

Library choices within the stack (LightGBM vs XGBoost, chart library, i18n library, ORM vs raw SQL), exact gate thresholds (from data), file and module naming inside the ADR layout, FX source, UI styling details.

## 9. Open items and risks

- **Data licence (blocking before charging):** resolve before feature 8 goes live.
- **App name and domain:** not chosen yet. Needed by feature 9; a working name is fine until then.
- **Repo:** a new private GitHub repo under `baranerdogan11` is needed before feature 1. Created once Baran says go.
