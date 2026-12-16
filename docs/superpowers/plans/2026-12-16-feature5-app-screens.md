# Feature 5: App Screens Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement **your one task** from this
> plan, test-first (superpowers:test-driven-development). Each task runs in its own thread with its own agent.
> Read the whole "Team rulebook" first: it is part of every task. Steps use checkbox (`- [ ]`) syntax.

**Goal:** An installable Next.js app in `web/` with Home, Search, Item detail, Movers and Settings screens in the
glassmorphism style, in English and Turkish, with prices in USD/GBP/TRY, reading the live API.

**Architecture:** A foundation task lays down the tokens, shared glass components, app shell, text system and test
rig. A data task adds one typed API client, the money formatter and a fixture mock API. Two small backend tasks add
daily exchange rates (`GET /fx`) and clean up the movers list. Then one agent per screen builds in parallel, each
inside its own folders. A QA task checks the whole app and puts it live as a second Vercel project.

**Tech Stack:** Next.js 16 (App Router) · React 19 · TypeScript (strict) · CSS Modules + CSS variables · next-intl 4
· Recharts 3 · Vitest 5 + Testing Library · Playwright 1.66 · @serwist/next 9 · Node 24 · (backend) Python 3.12,
FastAPI, psycopg, Postgres.

**Spec:** `docs/superpowers/specs/2026-12-16-feature5-app-screens-design.md`

---

## Team rulebook (Global Constraints)

Every task follows all of this. If a rule blocks you, say so in your PR instead of working around it.

### Who owns what

| Folder / file | Owner task | Others may… |
|---|---|---|
| `web/src/styles/tokens.css`, `globals.css` | T1 Foundation | read only. Need a new token? Add it in your PR **and** list it under "Shared changes" in the PR body |
| `web/src/components/ui/*`, `web/src/components/shell/*` | T1 | use only; additive prop changes allowed under "Shared changes" |
| `web/src/lib/format.ts`, `web/src/lib/prefs.ts`, `web/src/i18n/*` | T1 | use only |
| `web/src/lib/api/*`, `web/src/lib/money/*`, `web/e2e/mock-api.mjs` | T4 Data | add fixture files in `web/src/lib/api/fixtures/` (never edit existing ones) |
| `web/src/app/<route>/`, `web/src/features/<screen>/` | that screen's task | not touch |
| `web/messages/<locale>/<namespace>.json` | the task named by the namespace (`common` = T1) | not touch |
| `api/`, `ct/`, `migrations/` | T2, T3 only | not touch |

### Folder layout (fixed)

```
web/
  package.json  next.config.ts  tsconfig.json  vitest.config.ts  playwright.config.ts  eslint.config.mjs
  messages/en/{common,home,search,item,movers,settings}.json   (same six under messages/tr/)
  public/icons/                       app icons (T9)
  e2e/                                Playwright specs: <screen>.spec.ts, mock-api.mjs
  src/app/layout.tsx                  root layout: fonts, providers, AppShell
  src/app/page.tsx                    Home            src/app/search/page.tsx      Search
  src/app/items/[itemId]/page.tsx     Item detail     src/app/movers/page.tsx      Movers
  src/app/settings/page.tsx           Settings        src/app/manifest.ts          (T9)
  src/styles/tokens.css  globals.css
  src/components/ui/      shared glass parts         src/components/shell/   AppShell, NavBar, Backdrop
  src/features/<screen>/  a screen's own components  src/lib/                api/, money/, format.ts, prefs.ts
  src/i18n/request.ts     next-intl config
```

### Naming and code conventions

- Components: `PascalCase.tsx`, styles beside it as `PascalCase.module.css`, test beside it as `PascalCase.test.tsx`.
  One component per file. Named exports only (pages and layouts excepted, as Next.js needs defaults).
- Helpers: `camelCase.ts`, tests `camelCase.test.ts`.
- No colour, radius, blur or font value written outside `tokens.css`: always `var(--token)`.
- No user-facing text in code: always `useTranslations('<namespace>')` / `getTranslations`. Message keys are
  `camelCase`, grouped one level deep (`"chart": {"range3m": "3M"}`). Every key exists in **both** `en` and `tr`.
- Prices from the API are USD numbers. Show them only through `formatMoney` (T4). Changes only through
  `formatChange` / `<PriceChange>` (T1).
- The API's `line_trend`, `line_position`, `line_suggestion` are English only: **never display them**. Build text
  from `trend` and `position` codes.
- Data fetching: server components call the T4 client functions; only Search calls the API from the browser.
- Accessibility: real `<button>`/`<a>`, `aria-label` on icon-only buttons, text contrast ≥ 4.5:1 on glass, touch
  targets ≥ 44 px, all motion off under `prefers-reduced-motion`.

### Glass tokens (copied from the chosen mockups, `tokens.css`, owned by T1)

```
--bg-gradient: linear-gradient(135deg, #0f0c29, #302b63, #24243e)
--orb-1: #ff6ec4   --orb-2: #7873f5   --orb-3: #00d4ff         (blurred background orbs)
--glass-bg: rgba(255,255,255,0.15)   --glass-border: 1px solid rgba(255,255,255,0.3)   --glass-blur: 20px
--radius-card: 20px   --font: 'Inter', system-ui, sans-serif   --text: #ffffff   --text-muted: rgba(255,255,255,0.75)
--primary: linear-gradient(135deg, #ff6ec4, #7873f5)
--up: #8CF5C8   --down: #FFB38A   --fair: #FFC46B
```
Glass always sits over the dark gradient; text is always white or `--text-muted`. Where `backdrop-filter` is
unsupported, fall back to `rgba(30,27,75,0.85)`.

### Branches, PRs, reviews

- Branch: `feature5/t<N>-<slug>` (e.g. `feature5/t6-item-detail`) unless your session assigns one; then use that.
- PR title: `Feature 5 (T<N>): <what it adds>`. Body: what it adds, how to check it, "Shared changes" (or "none"),
  and the plain-language walkthrough link.
- Walkthrough for Baran: `/mnt/project-files/feature5/t<N>-walkthrough.md` (what was built, why, how the pieces
  connect, 3-question quiz), like Feature 4's.
- Before asking Baran to merge: CI green and one fresh reviewer agent pass (superpowers:requesting-code-review).
  Baran merges. Merge in wave order (below); a later-wave PR rebases on main after each merge.

### Done for every web task

`cd web && npm run lint && npm run typecheck && npm test && npm run build && npm run e2e` all pass, in CI too.

## Review Focus

1. **API down or slow** (timeout, 500): every screen shows a glass error card with "Try again", never a blank page
   or a stack trace. Tests: T5 `search shows error state on 500`, T6/T7/T8 route `error.tsx` e2e with the
   `error500` fixture id.
2. **An item with no reading or no history** (new cards: `reading: null`, `usual_range: null`): item page shows
   price and chart without zones and the text "Too new to call". Test: T6 `item without reading`.
3. **Long names and Turkish text at 390 px** ("Pokémon Center Elite Trainer Box…"; Turkish strings are ~30%
   longer): text wraps or truncates with ellipsis, nothing overflows sideways. Test: every screen's e2e asserts
   `document.body.scrollWidth <= 390` in `tr`.
4. **No exchange rate** (`/fx` fails or lacks a currency): prices fall back to USD with a small "USD" note, never
   `NaN` or `£undefined`. Test: T4 `formatMoney falls back to USD`.
5. **Missing image** (`image_url: null` or a broken URL): a glass placeholder with the item kind's icon. Test: T1
   `ItemThumb shows placeholder for null src`.

---

## Order and dependencies

```
Wave 1 (parallel):  T1 Foundation      T2 Exchange rates (backend)      T3 Movers clean-up (backend)
Wave 2:             T4 API client, money and mock API          (needs T1 merged; uses T2's /fx contract)
Wave 3 (parallel):  T5 Search   T6 Item detail   T7 Movers   T8 Home   T9 Settings + install   (need T1 + T4)
Wave 4:             T10 QA and go-live                          (needs all; T2 and T3 deployed)
```

---

### Task 1: Foundation (role: platform lead)

**Depends on:** nothing. **Branch:** `feature5/t1-foundation`

**Files:**
- Create: everything under `web/` in the layout above except `src/lib/api`, `src/lib/money`, `src/features`, the
  screen routes' contents (create each route as a placeholder page showing its title), `manifest.ts`, `public/icons`.
- Create: `.github/workflows/web.yml` (on PRs and pushes touching `web/**`: Node 24, `npm ci`, lint, typecheck,
  vitest, build, Playwright chromium).
- Create: all twelve message files; `common` filled, the other five `{}`.

**Interfaces (produces):**
- `tokens.css` exactly as the rulebook.
- `lib/prefs.ts`: `type Locale = 'en'|'tr'`, `type Currency = 'USD'|'GBP'|'TRY'`,
  `getPrefs(): Promise<{locale: Locale; currency: Currency}>` (server, reads cookies `NEXT_LOCALE` and `ct_currency`,
  defaults `en`/`USD`), `PREF_COOKIES = {locale: 'NEXT_LOCALE', currency: 'ct_currency'}`.
- `lib/format.ts`: `formatChange(change: number | null, locale: Locale): string` via `Intl.NumberFormat` percent, 1 decimal,
  `signDisplay: 'exceptZero'` (`+4.2%` in EN, `-%3,0` in TR), `—` for null; `formatPercent`, `formatDate(iso: string, locale: Locale): string`.
- `i18n/request.ts`: next-intl without i18n routing, locale from `getPrefs()`, messages = the six namespace files
  merged as `{common, home, search, item, movers, settings}`.
- `components/shell`: `AppShell({children})` with `Backdrop` (gradient + 3 orbs) and `NavBar` (bottom bar
  < 1024 px, side bar ≥ 1024 px; items Home `/`, Search `/search`, Movers `/movers`, Settings `/settings`; active
  item has `aria-current="page"`).
- `components/ui` (each with a test):
  `GlassCard({as?: 'section'|'article'|'div', padding?: 'sm'|'md'|'lg', className?, children})`,
  `Button({variant?: 'primary'|'ghost', href?: string, ...buttonProps})`,
  `PriceChange({change: number|null})` (arrow + `formatChange`, `--up`/`--down`, label "up"/"down" for screen readers),
  `ItemThumb({src: string|null, alt: string, kind?: 'single'|'sealed', size?: 48|96|240})` (kind picks the
  placeholder icon; `/movers` rows carry no kind, so a generic icon then),
  `ItemRow({href, imageUrl, kind?, name, subtitle, price: string, change: number|null})` (price arrives formatted),
  `SegmentedLinks({label: string, options: {label: string; href: string; active: boolean}[]})`,
  `LockBadge({})` ("Pro" + lock icon), `LockedPanel({title: string, children?})` (blurred placeholder + LockBadge),
  `Skeleton({width?, height})`, `EmptyState({title, body?, action?})`, `ErrorState({title?, onRetry?: () => void})`.
- `package.json` scripts: `dev`, `build`, `lint`, `typecheck`, `test` (vitest run), `e2e` (playwright test).
- `playwright.config.ts`: projects `phone` (390×844) and `desktop` (1280×800); `webServer` runs `next dev` on 3000
  with `NEXT_PUBLIC_API_URL=http://localhost:4010` (T4 adds the mock API server to this list).

- [ ] **Step 1:** Scaffold Next.js 16 + TS strict in `web/`, add Vitest, Testing Library, Playwright, ESLint; commit.
- [ ] **Step 2:** Failing tests: `formatChange(0.042,'en') === '+4.2%'`, `formatChange(-0.03,'tr') === '-%3,0'`,
      `formatChange(null,'en') === '—'`; `getPrefs()` defaults to `{locale:'en', currency:'USD'}` with no cookies
      and ignores an unknown cookie value like `ct_currency=EUR`.
- [ ] **Step 3:** Implement `format.ts`, `prefs.ts`, `i18n/request.ts`; tests pass; commit.
- [ ] **Step 4:** Failing component tests: `PriceChange` up/down/null (class and text), `ItemThumb shows placeholder
      for null src`, `ItemRow` renders a link with name, subtitle, price, `LockedPanel` has the Pro badge,
      `ErrorState` calls `onRetry` on click, `SegmentedLinks` marks the active link `aria-current="page"`.
- [ ] **Step 5:** Implement tokens, globals and the ui parts; tests pass; commit.
- [ ] **Step 6:** Shell + nav + placeholder routes; e2e `shell.spec.ts`: on both viewports all four nav links
      reach their page, active item marked, body not wider than the viewport, page language follows `NEXT_LOCALE=tr`.
- [ ] **Step 7:** `web.yml` workflow; push; CI green; commit.
- [ ] **Step 8:** A `/dev/ui` route (not linked in nav) showing every ui part, for reviewers and for Baran's
      walkthrough screenshots.

**Done check:** CI green; `/dev/ui` at 390 px shows every part in the glass style with white, readable text; the
shell e2e passes on phone and desktop in EN and TR.

---

### Task 2: Exchange rates (role: backend engineer)

**Depends on:** nothing. **Branch:** `feature5/t2-fx-rates`

**Files:**
- Create: `migrations/002_fx.sql`, `ct/sources/fx.py`, `api/queries/fx.sql`, `tests/test_fx.py`
- Modify: `ct/publish.py` (publish `fx_rates`), `.github/workflows/update.yml` (fetch rates before publish),
  `api/app.py` (`GET /fx`), `scripts/smoke.py` (check `/fx`), `docs/SCHEMA.md`, `docs/DEPLOY.md` if setup changes

**Interfaces (produces):**
- Table `fx_rates(date date, currency text, per_usd real, primary key (date, currency))`, currencies `GBP`, `TRY`.
- `ct/sources/fx.py`: `fetch_rates(day: date | None = None) -> dict[str, float]` from Frankfurter (ECB data, free,
  no key; verify the current base URL in its docs) with `base=USD&symbols=GBP,TRY`.
- `GET /fx` → `{"date": "2026-12-15", "base": "USD", "rates": {"USD": 1.0, "GBP": 0.79, "TRY": 34.6}}`, latest
  date in the table; `503` with `{"detail": "no exchange rates yet"}` when empty.

- [ ] **Step 1:** Failing tests: `fetch_rates` parses a recorded Frankfurter response (fixture, no network);
      `/fx` returns the latest day's rates with `USD: 1.0` added; `/fx` returns 503 on an empty table; publish
      keeps the last 30 days of rates and an all-or-nothing swap still holds.
- [ ] **Step 2:** Implement; the publish row-count check (`MAX_CHANGE`) must not trip on this tiny table (exempt it
      or check "has today's or yesterday's rate" instead). Tests pass; `ruff check .`; commit.
- [ ] **Step 3:** Weekend/holiday: ECB publishes no rate; store the latest available rate under its own date and
      let `/fx` report that date. Test `fx keeps friday rate on sunday`.
- [ ] **Step 4:** Smoke script checks `/fx` has GBP and TRY > 0; commit; PR.

**Done check:** CI green; after merge and the next nightly run, the smoke workflow passes including `/fx`.

---

### Task 3: Movers clean-up (role: data engineer)

**Depends on:** nothing. **Branch:** `feature5/t3-movers-cleanup`

**Files:** Modify `api/queries/movers.sql`, `tests/test_movers.py`, `tests/api_seed.py` (new seed rows),
`docs/learning/your-piece-movers.md` (one paragraph on the new rules).

**Interfaces:** `/movers` response shape unchanged (T4 depends on it).

- [ ] **Step 1:** Failing tests: `cheap start price is not a mover` (seed $0.48 → $10.24, absent from risers);
      `thinly traded is not a mover` (fewer than 5 non-null prices in the window's last `window+1` days of
      `price_series.prices`, absent); an item with start ≥ $5, current ≥ $5 and 5+ priced days still ranks.
- [ ] **Step 2:** Add `start_price >= 5` and the priced-days rule (join `price_series`, count non-null entries in
      the trailing slice) to `movers.sql`, keeping the existing four commented steps readable. Tests pass; commit.
- [ ] **Step 3:** Check speed: `explain analyze` on a copy of production-size seed or note in the PR that the
      trailing-slice count runs per candidate row only (rows already filtered by `market >= 5`).

**Done check:** CI green; after deploy, the live top 20 risers for 7 days contain no item whose start price is under $5.

---

### Task 4: API client, money and mock API (role: data/front-end integration)

**Depends on:** T1 merged. Uses T2's `/fx` contract (works before T2 is live, falling back to USD).
**Branch:** `feature5/t4-api-client`

**Files:**
- Create: `web/src/lib/api/types.ts`, `client.ts`, `client.test.ts`, `fixtures/*.json`
- Create: `web/src/lib/money/formatMoney.ts`, `formatMoney.test.ts`, `MoneyProvider.tsx`, `getMoney.ts`
- Create: `web/e2e/mock-api.mjs`; Modify: `web/playwright.config.ts` (add the mock API web server on 4010),
  `web/src/app/layout.tsx` (wrap children in `MoneyProvider`) — both under "Shared changes".

**Interfaces (produces):**
- `types.ts` (exact shapes of the live API; field names snake_case as the API sends them):
  `Kind`, `Trend = 'rising'|'falling'|'steady'|'unknown'`, `Locked = {locked: true}`, `Health`, `SearchResult`,
  `Reading` (`usual_low, typical, usual_high, position, trend, suggestion: Locked | PaidSuggestion`), `Variant`
  (`variant_id, variant, last_date, market, low, high, change_7d, change_30d, reading: Reading | null`), `Item`,
  `History` (`start_date, prices: (number|null)[], usual_range: {low, typical, high} | null, big_moves: string[]`),
  `Mover`, `Movers` (`window: 7|30, kind, risers: Mover[], fallers: Mover[]`), `Forecast = Locked | {...}`,
  `Fx` (`date, base: 'USD', rates: Partial<Record<Currency, number>>`).
- `client.ts`: `getHealth()`, `searchItems(q: string, limit = 20)`, `getItem(itemId)`,
  `getHistory(variantId, range: '3m'|'1y'|'all')`, `getMovers({window, kind?, limit?})`, `getForecast(variantId)`,
  `getFx(): Promise<Fx | null>` (null on any failure). Base URL `process.env.NEXT_PUBLIC_API_URL`. Server calls use
  `next: {revalidate: 3600}`. Non-2xx throws `ApiError {status: number, path: string}`; `getItem` on 404 returns `null`.
- `formatMoney(usd: number, currency: Currency, fx: Fx | null, locale: Locale): string`.
- Server: `getMoney(): Promise<(usd: number) => string>` (reads prefs + fx once per request).
  Client: `<MoneyProvider currency fx locale>` + `useMoney(): (usd: number) => string`.
- Mock API routes: `/health`; `/search?q=X` → `fixtures/search-X.json` or `search-empty.json`; `/items/:id` →
  `item-:id.json` or 404; `/variants/:id/history` → `history-:id.json`; `/variants/:id/forecast` →
  `forecast-locked.json`; `/movers?window=W&kind=K` → `movers-W-K.json` (`K` = `all` when absent); `/fx` → `fx.json`;
  any id `error500` → 500. Fixtures are trimmed copies of real live responses (fetch them from GitHub Actions or
  the existing smoke output; cloud sessions are blocked by Vercel's checkpoint).

- [ ] **Step 1:** Failing tests: `formatMoney(812,'USD',null,'en') === '$812.00'`; GBP with rate 0.79 → `£641.48`;
      TRY with 34.6 in `tr` → `₺28.095,20`; `formatMoney falls back to USD` when `fx` is null or lacks the
      currency; client builds `/movers?window=7&kind=sealed&limit=20`; `getItem` returns null on 404;
      `ApiError` carries the status on 500; `getFx` returns null on network failure.
- [ ] **Step 2:** Implement types, client, money; tests pass; commit.
- [ ] **Step 3:** Fixtures (at least: one sealed item with full reading, one single with `reading: null` and short
      history, movers 7/30 × all/single/sealed, search `charizard`, `fx.json`), mock API, Playwright wiring;
      e2e `mock-api.spec.ts` hits `/health` through the app shell; commit.

**Done check:** CI green; a reviewer can run `npm run e2e` locally with no network.

---

### Task 5: Search screen (role: screen engineer)

**Depends on:** T1, T4. **Files:** `web/src/app/search/page.tsx`, `web/src/features/search/*`,
`web/messages/{en,tr}/search.json`, `web/e2e/search.spec.ts`.

- [ ] **Step 1:** Failing tests: no request under 2 characters; one request after typing `chari` within 250 ms
      (debounce, fake timers); results render as `ItemRow` with set, number and money; `search shows error state
      on 500`; "No matches for “xyz”" empty state; query kept in the URL (`/search?q=charizard`) so back works.
- [ ] **Step 2:** Implement `SearchBox` (client, `useMoney`, `searchItems`), result list, states; tests pass; commit.
- [ ] **Step 3:** e2e: type "charizard" at 390 px → results → tap first → lands on `/items/<id>`; TR labels; no
      horizontal overflow.

**Done check:** On the deployed preview, typing "charizard" lists Charizard cards with prices in the chosen currency.

---

### Task 6: Item detail screen (role: screen engineer, charts)

**Depends on:** T1, T4. **Files:** `web/src/app/items/[itemId]/{page,loading,error,not-found}.tsx`,
`web/src/features/item/*` (`ItemHeader`, `VariantPicker`, `PriceChart`, `ReadingCard`, `SuggestionBanner`,
`ForecastPanel`), `web/messages/{en,tr}/item.json`, `web/e2e/item.spec.ts`.

**Interfaces (consumes):** `getItem`, `getHistory`, `getForecast`, `getMoney`, ui parts. Variant chosen by
`?variant=<id>` (default: first, the most valuable); range by `?range=3m|1y|all` (default `1y`).

**Rules:**
- Chart zones from `usual_range`: below `low` = "Good deal" (`--up`, 15% opacity), `low`–`high` = "Fair"
  (`--fair`), above `high` = "Pricey" (`--down`). Typical as a dashed line. `big_moves` as dots. Nulls in `prices`
  are gaps, not zeros. Dates: `start_date` + index days.
- Reading text from codes (in `item.json`): trend `rising|falling|steady|unknown` ("Too new to call");
  position < 0 "Below its usual range", ≤ 0.33 "Near the bottom of its usual range", ≥ 0.66 "Near the top",
  > 1 "Above its usual range", otherwise "In the middle of its usual range" (same cut-offs as
  `ct/model/interpret.py`).
- `SuggestionBanner` and `ForecastPanel` render `LockedPanel` when the API answers `{locked: true}`. No buy
  button yet (Feature 8).

- [ ] **Step 1:** Failing tests: `PriceChart` draws three zone areas and gaps for nulls (Recharts renders SVG:
      assert zone elements by `data-zone`); `item without reading` shows no zones and "Too new to call";
      `ReadingCard` text for position −0.2, 0.2, 0.5, 0.8, 1.3 in EN and TR; locked suggestion and forecast show
      the Pro badge; variant switch updates the URL.
- [ ] **Step 2:** Implement; tests pass; commit.
- [ ] **Step 3:** `not-found.tsx` for unknown ids; `error.tsx` with retry; `loading.tsx` skeleton; e2e on both
      viewports incl. range tabs, `error500`, TR, no overflow.

**Done check:** For the fixture booster box, the chart shows the three zones, the reading reads correctly in EN
and TR, and the suggestion and forecast show as locked Pro panels.

---

### Task 7: Movers screen (role: screen engineer)

**Depends on:** T1, T4 (T3 changes data only, not shape). **Files:** `web/src/app/movers/{page,loading,error}.tsx`,
`web/src/features/movers/*`, `web/messages/{en,tr}/movers.json`, `web/e2e/movers.spec.ts`.

- [ ] **Step 1:** Failing tests: window tabs and kind filter are `SegmentedLinks` driven by
      `?window=7|30&kind=all|single|sealed` (bad values fall back to 7/all); risers and fallers lists of up to 20
      `ItemRow`s linking to `/items/<item_id>?variant=<variant_id>`, subtitle = set · variant; an empty list shows
      `EmptyState`.
- [ ] **Step 2:** Implement; tests pass; e2e (both viewports, TR, `error500` via a fixture); commit.

**Done check:** On the preview, switching to "30 days · Sealed" shows sealed risers and fallers with prices in the
chosen currency, and each row opens its item page on the right variant.

---

### Task 8: Home screen (role: screen engineer)

**Depends on:** T1, T4. **Files:** `web/src/app/{page,loading,error}.tsx` (page replaces T1's placeholder),
`web/src/features/home/*`, `web/messages/{en,tr}/home.json`, `web/e2e/home.spec.ts`.

- [ ] **Step 1:** Failing tests: header shows "Prices as of <date>" from `getHealth().price_date` (formatted with
      `formatDate`); top 5 risers and top 5 fallers from `getMovers({window: 7, limit: 5})`; "See all movers" links
      to `/movers`; the search field is a link/button to `/search` (focuses the box there); the "Your collection"
      glass card says it arrives with sign-in and has no dead buttons.
- [ ] **Step 2:** Implement; tests pass; e2e (both viewports, TR, API error shows `ErrorState` but the search entry
      still works); commit.

**Done check:** Opening the app shows today's date, 5 risers, 5 fallers and the collection slot, matching the
K-Home mockup's layout.

---

### Task 9: Settings and install-as-app (role: screen engineer, PWA)

**Depends on:** T1, T4. **Files:** `web/src/app/settings/page.tsx`, `web/src/features/settings/*`
(incl. `actions.ts` server action), `web/messages/{en,tr}/settings.json`, `web/src/app/manifest.ts`,
`web/public/icons/*`, service worker via `@serwist/next` (`web/src/app/sw.ts`, `next.config.ts` under "Shared
changes"), `web/e2e/settings.spec.ts`.

**Interfaces (consumes):** `PREF_COOKIES`, `Locale`, `Currency` from `lib/prefs.ts`.

- [ ] **Step 1:** Failing tests: page also shows a short "Dark theme only for now" note and an About line
      (data from TCGplayer via tcgcsv.com, prices in USD converted daily); `setPreference('currency','GBP')` sets `ct_currency` for 1 year and rejects
      `EUR`; `setPreference('locale','tr')` sets `NEXT_LOCALE`; the page shows both choices as radio groups with the
      current value checked; manifest has name, short name, `display: 'standalone'`, theme colour `#0f0c29`, icons
      192 and 512 (+ maskable).
- [ ] **Step 2:** Implement settings, manifest, icons (simple glass gradient mark; final logo comes with Feature 9),
      service worker caching the app shell only (API answers are not cached offline); tests pass; commit.
- [ ] **Step 3:** e2e: choose Türkçe → nav labels turn Turkish; choose GBP → Home prices show `£`; reload keeps
      both.

**Done check:** On the preview, switching to Türkçe and GBP changes every screen; Chrome shows "Install app".

---

### Task 10: QA and go-live (role: QA and release)

**Depends on:** T1–T9 merged; T2 and T3 live on the API. **Files:** `web/e2e/journeys.spec.ts`,
`docs/DEPLOY.md` (new "3. Vercel (the app)" section), `README.md` (app link).

- [ ] **Step 1:** Journey e2e on both viewports in EN and TR: Home → mover → item → change range → Search →
      item → Settings (GBP) → back to item shows `£`.
- [ ] **Step 2:** Accessibility pass with `@axe-core/playwright` on all five screens: zero serious/critical issues;
      fix ownership: open an issue per finding for the owning task's folder, or fix directly if trivial and list
      it under "Shared changes".
- [ ] **Step 3:** Write the Vercel steps for Baran, click by click (he is new to the dashboard): Add New → Project →
      same repo → Root Directory `web` → env `NEXT_PUBLIC_API_URL=https://collectibles-tracker-alpha.vercel.app`
      → Deploy. Check whether the API's firewall blocks calls from the app's server (both on Vercel); if it does,
      document the fix.
- [ ] **Step 4:** After Baran deploys: run the journey e2e against the live app URL from GitHub Actions (cloud
      sessions are blocked by Vercel's checkpoint) via a manual `web-smoke.yml` workflow; record the result in
      the PR.

**Done check:** The live app URL passes the journey test from GitHub Actions; Lighthouse PWA "installable" passes;
Baran has opened it on his phone.
