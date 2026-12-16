# Feature 5: the app screens (design)

Status: proposed 2026-12-16, waiting for Baran's approval. Plan: `docs/superpowers/plans/2026-12-16-feature5-app-screens.md`.

## Intent

Turn the live read-only API into an app people can open on a phone or a desktop: find a card or product, see its
price chart with a plain reading, and check today's biggest movers. It is the first thing a user will see, so it
has to look like the glassmorphism mockups Baran chose on 2026-12-04 (canvas row "Chosen style: Glassmorphism":
K-Home, K-Detail, K-Movers, K-Search).

Baran wants the build run like a small company: one agent per task, each owning a clear part, all following one
shared rulebook so the pieces fit together without rework. Every task ships as its own PR with a plain-language
walkthrough, because Baran wants to understand everything that gets built.

## Goals

- Five screens: **Home**, **Search**, **Item detail**, **Movers**, **Settings**.
- Glassmorphism look from one tokens file; works from a 390 px phone to a 1280 px desktop.
- English and Turkish text from day one; prices in USD, GBP or TRY.
- Paid parts (the suggestion and the forecast fan) shown as locked, never hidden or broken.
- Installable as an app (manifest + service worker).
- Cleaner movers list (no cheap, rarely traded cards at the top).

## Non-goals

- Sign-in, portfolio, holdings, P&L (Feature 6). Home keeps a "your collection, coming with sign-in" slot.
- Alerts (Feature 7), payments and unlocking (Feature 8), the public accuracy page (Feature 9).
- Native apps.

## Anti-goals (failure even if it works)

- Unreadable glass: white text on a pale blurred card, or contrast under 4.5:1.
- A paywall that hides basic prices, the chart or the usual range. Those stay free.
- Turkish users seeing English sentences: the app builds its reading text from the API's codes, not from the
  English `line_*` strings.
- Screens that crash or go blank when the API is slow, down, or has no reading for an item.

## Decisions

| Decision | Choice | Why |
|---|---|---|
| Home before accounts | **Market home**: today's top movers + search, plus a collection slot | Chosen by Baran 2026-12-16 |
| Where the app lives | `web/` in this repo, a second Vercel project with Root Directory `web` | API stays untouched; one repo for the CV |
| Framework | Next.js 16 (App Router), React 19, TypeScript strict | ADR-001 |
| Styling | CSS Modules + CSS variables in one `tokens.css`, no Tailwind | Glass effects are custom anyway; one less thing to learn |
| Text (i18n) | next-intl 4, locale kept in a cookie (no `/en` `/tr` in URLs), one message file per screen | Each task edits only its own message file, so PRs don't collide |
| Chart | Recharts 3 | Has shaded areas (price zones, forecast fan) built in; well documented |
| Data | Server components fetch the API (`revalidate: 3600`, data changes nightly); Search calls the API from the browser while typing | API already allows browser calls (CORS `*`) |
| Currency | New nightly exchange rate (European Central Bank via Frankfurter, free, no key) + `GET /fx`; USD fallback | Covers GBP and TRY; daily, like the prices |
| Tests | Vitest + Testing Library for parts; Playwright at 390 and 1280 px, EN and TR, against a fixture mock API | Mirrors the Player Labs' quality bar |
| Movers clean-up | Start price ≥ $5 too, and at least 5 priced days in the window | Raised from the live list ($0.48 → $10.24 reverse holos) |

## Approaches considered (how to split the work)

| | Approach | Trade-off |
|---|---|---|
| **A (chosen)** | Foundation first (tokens, shared parts, shell, test rig), then one agent per screen in parallel | Screens can't start until the foundation merges, but they all look and behave the same |
| B | One agent per screen from day one, each styling its own | Fastest start, but five slightly different glass styles and duplicated parts |
| C | One agent builds everything | Most coherent, but no parallel work and not the company-style build Baran asked for |

## Screens (what the user sees)

- **Home**: header with the price date, search bar (goes to Search), "Top risers" and "Top fallers" (5 each,
  7 days, from `/movers`), "See all movers" link, and a glass "Your collection" card saying it arrives with
  sign-in.
- **Search**: input with results as you type (from 2 characters, 250 ms pause), each row a thumbnail, name, set,
  number and price. Empty, no-results and error states.
- **Item detail**: image, name, set, variant picker; price and 7/30-day change; chart with range tabs
  (3M, 1Y, All), the usual range drawn as zones (below = good deal, inside = fair, above = pricey) and big-move
  dots; the free reading (trend + where today sits) built from codes; a locked "Suggestion" banner and a locked
  "30/90-day forecast" panel with a Pro badge.
- **Movers**: tabs 7 days / 30 days, filter All / Singles / Sealed, risers and fallers lists (20 each).
- **Settings**: language (English, Türkçe), currency (USD, GBP, TRY), theme note (dark only for now), about.
- Navigation: bottom bar on phones (Home, Search, Movers, Settings), side bar from 1024 px.

## Left to the builders

Exact spacing inside each screen, loading skeleton shapes, icon set (inline SVG), animation details (respect
`prefers-reduced-motion`).
