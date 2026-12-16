import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError, FX_TIMEOUT_MS, getForecast, getFx, getHealth, getHistory, getItem, getMovers, searchItems } from './client';
import fx from './fixtures/fx.json';
import health from './fixtures/health.json';

const BASE = 'http://api.test';
const fetchMock = vi.fn<typeof fetch>();

function answer(status: number, body: unknown) {
  return new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
}

/** The URL of the n-th fetch call, without the base. */
function calledPath(n = 0) {
  return String(call(n)[0]).replace(BASE, '');
}

/** The arguments of the n-th fetch call. */
function call(n = 0) {
  const args = fetchMock.mock.calls[n];
  if (!args) throw new Error(`fetch was not called ${n + 1} times`);
  return args;
}

beforeEach(() => {
  vi.stubEnv('NEXT_PUBLIC_API_URL', `${BASE}/`);
  vi.stubGlobal('fetch', fetchMock);
});

afterEach(() => {
  fetchMock.mockReset();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe('api client', () => {
  it('reads the base URL from NEXT_PUBLIC_API_URL and caches server answers for an hour', async () => {
    fetchMock.mockResolvedValueOnce(answer(200, health));
    await expect(getHealth()).resolves.toEqual(health);
    expect(String(call()[0])).toBe(`${BASE}/health`);
    expect(call()[1]).toMatchObject({ next: { revalidate: 3600 } });
  });

  it('builds /movers?window=7&kind=sealed&limit=20', async () => {
    fetchMock.mockResolvedValueOnce(answer(200, { window: 7, kind: 'sealed', risers: [], fallers: [] }));
    await getMovers({ window: 7, kind: 'sealed' });
    expect(calledPath()).toBe('/movers?window=7&kind=sealed&limit=20');
  });

  it('leaves kind out for all kinds', async () => {
    fetchMock.mockResolvedValueOnce(answer(200, { window: 30, kind: null, risers: [], fallers: [] }));
    await getMovers({ window: 30, limit: 5 });
    expect(calledPath()).toBe('/movers?window=30&limit=5');
  });

  it('encodes search words and ids', async () => {
    fetchMock.mockImplementation(async () => answer(200, {}));
    await searchItems('sun & moon');
    await getHistory('pokemon:tcgp:1:normal', '3m');
    await getForecast('pokemon:tcgp:1:normal');
    expect(calledPath(0)).toBe('/search?q=sun+%26+moon&limit=20');
    expect(calledPath(1)).toBe('/variants/pokemon%3Atcgp%3A1%3Anormal/history?range=3m');
    expect(calledPath(2)).toBe('/variants/pokemon%3Atcgp%3A1%3Anormal/forecast');
  });

  it('getItem returns null on 404', async () => {
    fetchMock.mockResolvedValueOnce(answer(404, { detail: 'item not found' }));
    await expect(getItem('pokemon:tcgp:nope')).resolves.toBeNull();
  });

  it('ApiError carries the status on 500', async () => {
    fetchMock.mockResolvedValueOnce(answer(500, { detail: 'boom' }));
    const error = await getItem('error500').catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({ status: 500, path: '/items/error500' });
  });

  it('a 404 from other calls is still an error', async () => {
    fetchMock.mockResolvedValueOnce(answer(404, { detail: 'variant not found' }));
    await expect(getHistory('nope', '1y')).rejects.toMatchObject({ status: 404 });
  });

  it('turns a network failure into an ApiError with status 0', async () => {
    fetchMock.mockRejectedValueOnce(new TypeError('fetch failed'));
    await expect(getHealth()).rejects.toMatchObject({ name: 'ApiError', status: 0, path: '/health' });
  });

  it('turns an answer that is not JSON (e.g. a proxy page) into an ApiError', async () => {
    fetchMock.mockResolvedValueOnce(new Response('<html>checkpoint</html>', { status: 200 }));
    await expect(getHealth()).rejects.toMatchObject({ name: 'ApiError', status: 200, path: '/health' });
  });

  it('gives up on a slow answer instead of hanging', async () => {
    fetchMock.mockResolvedValueOnce(answer(200, health));
    await getHealth();
    expect(call()[1]?.signal).toBeInstanceOf(AbortSignal);
  });
});

describe('getFx', () => {
  it('returns the day’s rates', async () => {
    fetchMock.mockResolvedValueOnce(answer(200, fx));
    await expect(getFx()).resolves.toEqual(fx);
  });

  it('getFx returns null on network failure', async () => {
    fetchMock.mockRejectedValueOnce(new TypeError('fetch failed'));
    await expect(getFx()).resolves.toBeNull();
  });

  it('returns null while the API has no rates yet (503)', async () => {
    fetchMock.mockResolvedValueOnce(answer(503, { detail: 'no exchange rates yet' }));
    await expect(getFx()).resolves.toBeNull();
  });

  it('waits only briefly, since every page needs the rates', async () => {
    vi.useFakeTimers();
    fetchMock.mockImplementationOnce(
      (_url, init) =>
        new Promise((_resolve, reject) => init?.signal?.addEventListener('abort', () => reject(init.signal?.reason))),
    );
    const fx = getFx();
    await vi.advanceTimersByTimeAsync(FX_TIMEOUT_MS);
    await expect(fx).resolves.toBeNull();
    vi.useRealTimers();
  });

  it('returns null for an answer without rates', async () => {
    fetchMock.mockResolvedValueOnce(answer(200, { date: '2026-12-15' }));
    await expect(getFx()).resolves.toBeNull();
  });
});
