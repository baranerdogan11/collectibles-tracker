// A stand-in for the real API, for browser tests and offline development. No network, no database:
// every answer is a JSON file in src/lib/api/fixtures/ (trimmed copies of real live answers).
//
//   node e2e/mock-api.mjs            listens on http://localhost:4010 (MOCK_API_PORT changes it)
//
// GET /health                          health.json
// GET /search?q=X                      search-X.json (X lower-cased, spaces as -), else search-empty.json
// GET /items/:id                       item-<id>.json, else 404            (in file names ":" becomes "_")
// GET /variants/:id/history?range=R    history-<id>.json, cut to 3m/1y like the API, else 404
// GET /variants/:id/forecast           forecast-locked.json
// GET /movers?window=W&kind=K&limit=N  movers-W-K.json (K = all when absent), cut to N per list
// GET /fx                              fx.json
// Any path part or query value equal to "error500" answers 500, so tests can show error screens.
// MOCK_API_FAIL=/movers,/fx makes those paths always answer 500: for screens whose URL can't carry
// "error500" (Home), run a second copy of the mock with it (see playwright.api-down.config.ts).
//
// Screen tasks may ADD fixture files (never edit existing ones); they are read on every request, no restart.

import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { fileURLToPath } from 'node:url';

const PORT = Number(process.env.MOCK_API_PORT ?? 4010);
const FIXTURES = fileURLToPath(new URL('../src/lib/api/fixtures/', import.meta.url));
const RANGE_DAYS = { '3m': 92, '1y': 366, all: null }; // same as api/app.py
const FAIL = 'error500';
const FAIL_PATHS = new Set((process.env.MOCK_API_FAIL ?? '').split(',').map((p) => p.trim()).filter(Boolean));

/** A fixture name for an id or search words: "pokemon:tcgp:1" → "pokemon_tcgp_1". Null if it can't be a file. */
function fileKey(value) {
  const key = value.trim().toLowerCase().replace(/:/g, '_').replace(/\s+/g, '-');
  return /^[a-z0-9_.-]+$/.test(key) && !key.includes('..') ? key : null;
}

async function fixture(name) {
  try {
    return JSON.parse(await readFile(`${FIXTURES}${name}.json`, 'utf8'));
  } catch (error) {
    if (error.code === 'ENOENT') return null;
    throw error;
  }
}

/** The `limit` query value, or null when the real API would refuse it (not a whole number from 1 to max). */
function readLimit(query, max) {
  const limit = Number(query.get('limit') ?? 20);
  return Number.isInteger(limit) && limit >= 1 && limit <= max ? limit : null;
}

const notFound = (detail) => [404, { detail }];
const invalid = (detail) => [422, { detail }];

/** Shortens a history to the asked range, as the API does. */
function cutHistory(history, range) {
  const keep = RANGE_DAYS[range];
  if (keep == null || history.prices.length <= keep) return { ...history, range };
  const skipped = history.prices.length - keep;
  const start = new Date(`${history.start_date}T00:00:00Z`);
  start.setUTCDate(start.getUTCDate() + skipped);
  const startDate = start.toISOString().slice(0, 10);
  return {
    ...history,
    range,
    start_date: startDate,
    prices: history.prices.slice(skipped),
    big_moves: history.big_moves.filter((day) => day >= startDate),
  };
}

async function answer(path, query) {
  const parts = path.split('/').filter(Boolean).map(decodeURIComponent);
  if (FAIL_PATHS.has(path)) return [500, { detail: `mock API: MOCK_API_FAIL has ${path}` }];
  if (parts.includes(FAIL) || [...query.values()].includes(FAIL)) return [500, { detail: 'mock API: error500 asked for' }];

  if (path === '/health') return [200, await fixture('health')];
  if (path === '/fx') return [200, await fixture('fx')];

  if (path === '/search') {
    const q = query.get('q') ?? '';
    if (q.trim().length < 2) return invalid('q needs at least 2 characters');
    const limit = readLimit(query, 50);
    if (limit === null) return invalid('limit must be 1 to 50');
    const key = fileKey(q);
    const found = (key && (await fixture(`search-${key}`))) || (await fixture('search-empty'));
    return [200, { ...found, query: q, results: found.results.slice(0, limit) }];
  }

  if (path === '/movers') {
    const window = query.get('window') ?? '7';
    const kind = query.get('kind') ?? 'all';
    if (!['7', '30'].includes(window)) return invalid('window must be 7 or 30');
    if (!['all', 'single', 'sealed'].includes(kind)) return invalid('kind must be single or sealed');
    const limit = readLimit(query, 50);
    if (limit === null) return invalid('limit must be 1 to 50');
    const movers = await fixture(`movers-${window}-${kind}`);
    if (!movers) return notFound(`no fixture movers-${window}-${kind}.json`);
    return [200, { ...movers, risers: movers.risers.slice(0, limit), fallers: movers.fallers.slice(0, limit) }];
  }

  if (parts[0] === 'items' && parts.length === 2) {
    const key = fileKey(parts[1]);
    const item = key && (await fixture(`item-${key}`));
    return item ? [200, item] : notFound('item not found');
  }

  if (parts[0] === 'variants' && parts.length === 3) {
    const [, variantId, what] = parts;
    if (what === 'forecast') return [200, { ...(await fixture('forecast-locked')), variant_id: variantId }];
    if (what === 'history') {
      const range = query.get('range') ?? '1y';
      if (!(range in RANGE_DAYS)) return invalid('range must be 3m, 1y or all');
      const key = fileKey(variantId);
      const history = key && (await fixture(`history-${key}`));
      return history ? [200, cutHistory(history, range)] : notFound('variant not found');
    }
  }

  return notFound('Not Found');
}

const server = createServer(async (req, res) => {
  const url = new URL(req.url ?? '/', 'http://mock');
  let status = 200;
  let body;
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    [status, body] = [405, { detail: 'Method Not Allowed' }];
  } else {
    try {
      [status, body] = await answer(url.pathname.replace(/\/+$/, '') || '/', url.searchParams);
    } catch (error) {
      [status, body] = [500, { detail: `mock API crashed: ${error.message}` }];
    }
  }
  // Search calls the API from the browser, so allow any origin, as the real API does.
  res.writeHead(status, { 'content-type': 'application/json', 'access-control-allow-origin': '*' });
  res.end(JSON.stringify(body));
});

server.listen(PORT, () => console.log(`mock API on http://localhost:${PORT}`));
