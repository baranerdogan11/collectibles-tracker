'use server';

import { cookies } from 'next/headers';
import { isCurrency, isLocale, PREF_COOKIES } from '@/lib/locales';

type Setting = keyof typeof PREF_COOKIES; // 'locale' | 'currency'

/**
 * Saves the reader's language or currency in a cookie for a year. A server action: the browser calls it like a
 * function, Next.js runs it on the server, and because it sets a cookie Next.js sends back the re-rendered page and
 * layout in the same round trip, so the nav, the page and every price switch over at once.
 *
 * Anyone can call a server action with any values, so both the name and the value are checked here.
 */
export async function setPreference(setting: Setting, value: string): Promise<{ ok: boolean }> {
  const valid = (setting === 'locale' && isLocale(value)) || (setting === 'currency' && isCurrency(value));
  if (!valid) return { ok: false };

  const jar = await cookies();
  jar.set(PREF_COOKIES[setting], value, {
    path: '/',
    maxAge: 60 * 60 * 24 * 365, // one year, in seconds
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
  });
  return { ok: true };
}
