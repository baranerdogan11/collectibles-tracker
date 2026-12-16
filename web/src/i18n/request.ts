import { getRequestConfig } from 'next-intl/server';
import { getPrefs } from '@/lib/prefs';
import { loadMessages } from './messages';

// No /en or /tr in URLs: the language comes from the NEXT_LOCALE cookie (see lib/prefs.ts).
export default getRequestConfig(async () => {
  const { locale } = await getPrefs();
  return {
    locale,
    messages: await loadMessages(locale),
    timeZone: 'UTC',
  };
});
