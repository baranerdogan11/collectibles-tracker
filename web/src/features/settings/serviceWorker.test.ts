// @vitest-environment node
// Tests for the service worker in public/sw.js. The worker is plain JavaScript that the browser runs on its own,
// so here it runs inside a small fake of the browser's worker world (self, caches, fetch).
import { readFileSync } from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const SW_SOURCE = readFileSync(path.resolve(process.cwd(), 'public/sw.js'), 'utf8') // vitest runs from web/;
const ORIGIN = 'https://app.example';

type FakeRequest = { url: string; method: string; mode: string };

class FakeCache {
  entries = new Map<string, Response>();
  async addAll(urls: string[]) {
    for (const url of urls) this.entries.set(new URL(url, ORIGIN).href, new Response(`precached ${url}`));
  }
  async put(request: FakeRequest | string, response: Response) {
    this.entries.set(typeof request === 'string' ? new URL(request, ORIGIN).href : request.url, response);
  }
  async match(request: FakeRequest | string) {
    const key = typeof request === 'string' ? new URL(request, ORIGIN).href : request.url;
    return this.entries.get(key)?.clone();
  }
}

class FakeCacheStorage {
  stores = new Map<string, FakeCache>();
  async open(name: string) {
    if (!this.stores.has(name)) this.stores.set(name, new FakeCache());
    return this.stores.get(name)!;
  }
  async keys() {
    return [...this.stores.keys()];
  }
  async delete(name: string) {
    return this.stores.delete(name);
  }
  async match(request: FakeRequest | string) {
    for (const store of this.stores.values()) {
      const hit = await store.match(request);
      if (hit) return hit;
    }
    return undefined;
  }
}

const OFFLINE_HTML =
  '<html><head><link rel="stylesheet" href="/_next/static/css/app.css"></head>' +
  '<body><script src="/_next/static/chunks/main.js" async></script><script src="/_next/static/chunks/main.js"></script></body></html>';

function loadWorker(scriptUrl = '/sw.js?v=build1') {
  const listeners = new Map<string, (event: unknown) => void>();
  const caches = new FakeCacheStorage();
  const fetch = vi.fn<(request: FakeRequest) => Promise<Response>>();
  const self = {
    location: new URL(scriptUrl, ORIGIN),
    addEventListener: (type: string, fn: (event: unknown) => void) => listeners.set(type, fn),
    skipWaiting: vi.fn().mockResolvedValue(undefined),
    clients: { claim: vi.fn().mockResolvedValue(undefined) },
  };
  vm.runInNewContext(SW_SOURCE, { self, caches, fetch, URL, Response, Promise });

  /** Runs a lifecycle event (install / activate) and waits for the work it hands to waitUntil. */
  async function lifecycle(type: 'install' | 'activate') {
    let work: Promise<unknown> = Promise.resolve();
    listeners.get(type)!({ waitUntil: (p: Promise<unknown>) => (work = p) });
    await work;
  }

  /** Runs a fetch event. Returns the worker's answer, or null when it lets the browser handle the request. */
  async function request(path: string, { method = 'GET', mode = 'cors' } = {}): Promise<Response | null> {
    let answer: Promise<Response> | null = null;
    const req: FakeRequest = { url: new URL(path, ORIGIN).href, method, mode };
    listeners.get('fetch')!({ request: req, respondWith: (p: Promise<Response>) => (answer = p), waitUntil: () => {} });
    return answer ? await answer : null;
  }

  return { self, caches, fetch, lifecycle, request };
}

describe('service worker (public/sw.js)', () => {
  let sw: ReturnType<typeof loadWorker>;
  beforeEach(() => {
    sw = loadWorker();
    // During install the worker downloads the offline page itself, to read which build files it needs.
    sw.fetch.mockImplementation(async (req) =>
      new Response(String(req).endsWith('/offline') || (req as FakeRequest).url?.endsWith('/offline') ? OFFLINE_HTML : 'x'),
    );
  });

  it('stores the offline page and the app icons when it installs, then takes over at once', async () => {
    await sw.lifecycle('install');
    expect(await (await sw.caches.match('/offline'))!.text()).toBe(OFFLINE_HTML);
    expect(await sw.caches.match('/icons/icon-192.png')).toBeDefined();
    expect(sw.self.skipWaiting).toHaveBeenCalled();
  });

  it('also stores the build files the offline page needs, so it shows styled and its button works', async () => {
    await sw.lifecycle('install');
    expect(await sw.caches.match('/_next/static/css/app.css')).toBeDefined();
    expect(await sw.caches.match('/_next/static/chunks/main.js')).toBeDefined();
  });

  it('names its caches after the build it came with (sw.js?v=…), so each deploy starts clean', async () => {
    await sw.lifecycle('install');
    expect(await sw.caches.keys()).toEqual(expect.arrayContaining(['ct-shell-build1', 'ct-static-build1']));
  });

  it('removes its own old caches when a new version activates, and leaves other caches alone', async () => {
    await sw.caches.open('ct-shell-old');
    await sw.caches.open('ct-static-old');
    await sw.caches.open('someone-else');
    await sw.lifecycle('install');
    await sw.lifecycle('activate');
    const names = await sw.caches.keys();
    expect(names).not.toContain('ct-shell-old');
    expect(names).not.toContain('ct-static-old');
    expect(names).toContain('someone-else');
    expect(names.some((n) => n.startsWith('ct-shell-'))).toBe(true);
    expect(sw.self.clients.claim).toHaveBeenCalled();
  });

  it('opens pages from the network and never stores them (they hold prices)', async () => {
    await sw.lifecycle('install');
    sw.fetch.mockResolvedValue(new Response('fresh page'));
    const answer = await sw.request('/movers', { mode: 'navigate' });
    expect(await answer!.text()).toBe('fresh page');
    expect(await sw.caches.match('/movers')).toBeUndefined();
  });

  it('shows the stored offline page when a page cannot load', async () => {
    await sw.lifecycle('install');
    sw.fetch.mockRejectedValue(new TypeError('Failed to fetch'));
    const answer = await sw.request('/items/pokemon_tcgp_1', { mode: 'navigate' });
    expect(await answer!.text()).toBe(OFFLINE_HTML);
  });

  it('keeps build files (/_next/static) after the first load and serves them from storage next time', async () => {
    sw.fetch.mockResolvedValue(new Response('chunk'));
    expect(await (await sw.request('/_next/static/chunks/app.js'))!.text()).toBe('chunk');
    sw.fetch.mockClear();
    expect(await (await sw.request('/_next/static/chunks/app.js'))!.text()).toBe('chunk');
    expect(sw.fetch).not.toHaveBeenCalled();
  });

  it('does not store a failed build-file answer', async () => {
    sw.fetch.mockResolvedValue(new Response('nope', { status: 404 }));
    await sw.request('/_next/static/chunks/missing.js');
    expect(await sw.caches.match('/_next/static/chunks/missing.js')).toBeUndefined();
  });

  it('leaves API calls, other sites, page data and form posts to the browser', async () => {
    expect(await sw.request('https://collectibles-tracker-alpha.vercel.app/movers?window=7')).toBeNull();
    expect(await sw.request('/movers?_rsc=abc')).toBeNull();
    expect(await sw.request('/settings', { method: 'POST' })).toBeNull();
    expect(sw.fetch).not.toHaveBeenCalled();
  });
});
