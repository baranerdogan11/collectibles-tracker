import { beforeEach, describe, expect, it, vi } from 'vitest';

const cookieJar = { set: vi.fn() };
vi.mock('next/headers', () => ({ cookies: async () => cookieJar }));

const { setPreference } = await import('./actions');

const ONE_YEAR_IN_SECONDS = 60 * 60 * 24 * 365;

describe('setPreference', () => {
  beforeEach(() => {
    cookieJar.set.mockClear();
  });

  it('saves the currency in ct_currency for one year', async () => {
    await expect(setPreference('currency', 'GBP')).resolves.toEqual({ ok: true });
    expect(cookieJar.set).toHaveBeenCalledOnce();
    expect(cookieJar.set).toHaveBeenCalledWith(
      'ct_currency',
      'GBP',
      expect.objectContaining({ path: '/', maxAge: ONE_YEAR_IN_SECONDS, sameSite: 'lax' }),
    );
  });

  it('saves the language in NEXT_LOCALE', async () => {
    await expect(setPreference('locale', 'tr')).resolves.toEqual({ ok: true });
    expect(cookieJar.set).toHaveBeenCalledWith('NEXT_LOCALE', 'tr', expect.objectContaining({ maxAge: ONE_YEAR_IN_SECONDS }));
  });

  it('rejects a currency the app does not offer (EUR) and sets no cookie', async () => {
    await expect(setPreference('currency', 'EUR')).resolves.toEqual({ ok: false });
    expect(cookieJar.set).not.toHaveBeenCalled();
  });

  it('rejects a language the app does not offer and an unknown setting name', async () => {
    await expect(setPreference('locale', 'de')).resolves.toEqual({ ok: false });
    // A server action can be called with anything from the browser, so the name is checked too.
    await expect(setPreference('theme' as never, 'light')).resolves.toEqual({ ok: false });
    await expect(setPreference('currency', 'en')).resolves.toEqual({ ok: false });
    expect(cookieJar.set).not.toHaveBeenCalled();
  });
});
