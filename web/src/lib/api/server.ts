import 'server-only';
import { cache } from 'react';
import * as api from './client';

// The API client for server components. Each call is shared within one page render, so the layout,
// generateMetadata and the page can all ask for the same thing and the API is asked once.
// (The client's fetches carry a timeout signal, which turns off Next.js's own fetch de-duplication.)
// The browser (Search) imports from './client' directly.

export { ApiError } from './client';
export const getHealth = cache(api.getHealth);
export const searchItems = cache(api.searchItems);
export const getItem = cache(api.getItem);
export const getHistory = cache(api.getHistory);
export const getForecast = cache(api.getForecast);
export const getFx = cache(api.getFx);

// cache() matches arguments by identity, so an options object would never match: take plain values.
const moversCached = cache((window: api.MoversArgs['window'], kind?: api.MoversArgs['kind'], limit?: number) =>
  api.getMovers({ window, kind, limit }),
);
export function getMovers({ window, kind, limit }: api.MoversArgs) {
  return moversCached(window, kind, limit);
}
