// The one way the app talks to the API. Server components call these; only Search calls them from the browser.
//
// Every function throws ApiError when the answer is not 2xx, when the network fails (status 0)
// or when the API takes longer than TIMEOUT_MS (status 0). Two exceptions, on purpose:
//   getItem answers null for an unknown item (404), so the page can show "not found";
//   getFx answers null on any failure, so prices fall back to US dollars.

import type { Forecast, Fx, Health, History, HistoryRange, Item, Kind, Movers, MoversWindow, SearchResponse } from './types';

/** The live API, used when NEXT_PUBLIC_API_URL is not set (e.g. a plain `npm run dev`). */
export const DEFAULT_API_URL = 'https://collectibles-tracker-alpha.vercel.app';

/** Server answers are cached this long (seconds): prices change once a night. */
export const REVALIDATE_SECONDS = 3600;

/** Give up after this long, so a slow API shows an error card instead of a page that never loads. */
export const TIMEOUT_MS = 10_000;

export class ApiError extends Error {
  readonly name = 'ApiError';

  constructor(
    /** The HTTP status, or 0 when no answer came back (network down, timeout). */
    readonly status: number,
    /** The API path asked for, e.g. "/items/pokemon:tcgp:1". */
    readonly path: string,
  ) {
    super(`API ${status || 'unreachable'} for ${path}`);
  }
}

function baseUrl(): string {
  // Written out in full so Next.js can inline it into the browser bundle at build time.
  return (process.env.NEXT_PUBLIC_API_URL || DEFAULT_API_URL).replace(/\/+$/, '');
}

const id = encodeURIComponent;

async function request<T>(path: string): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`${baseUrl()}${path}`, {
      headers: { accept: 'application/json' },
      next: { revalidate: REVALIDATE_SECONDS },
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
  } catch {
    throw new ApiError(0, path);
  }
  if (!response.ok) throw new ApiError(response.status, path);
  return (await response.json()) as T;
}

export function getHealth(): Promise<Health> {
  return request('/health');
}

/** Items whose name looks like `q` (typos allowed). The API needs at least 2 characters. */
export function searchItems(q: string, limit = 20): Promise<SearchResponse> {
  return request(`/search?${new URLSearchParams({ q, limit: String(limit) })}`);
}

/** One item with its variants, or null when no item has this id. */
export async function getItem(itemId: string): Promise<Item | null> {
  try {
    return await request<Item>(`/items/${id(itemId)}`);
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) return null;
    throw error;
  }
}

export function getHistory(variantId: string, range: HistoryRange): Promise<History> {
  return request(`/variants/${id(variantId)}/history?range=${range}`);
}

/** Biggest risers and fallers. Leave `kind` out for all kinds. */
export function getMovers({ window, kind, limit = 20 }: { window: MoversWindow; kind?: Kind; limit?: number }): Promise<Movers> {
  const params = new URLSearchParams({ window: String(window) });
  if (kind) params.set('kind', kind);
  params.set('limit', String(limit));
  return request(`/movers?${params}`);
}

/** The forecast fan: answers {locked: true} until paid plans arrive. */
export function getForecast(variantId: string): Promise<Forecast> {
  return request(`/variants/${id(variantId)}/forecast`);
}

/** Today's exchange rates, or null when they are missing for any reason (prices then show in US dollars). */
export async function getFx(): Promise<Fx | null> {
  try {
    const fx = await request<Fx>('/fx');
    return fx && typeof fx.rates === 'object' && fx.rates !== null ? fx : null;
  } catch {
    return null;
  }
}
