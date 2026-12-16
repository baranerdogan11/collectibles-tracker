import type { Locale } from '@/lib/locales';

/** One message file per screen, so each screen's task edits only its own file. */
export const NAMESPACES = ['common', 'home', 'search', 'item', 'movers', 'settings'] as const;
export type Namespace = (typeof NAMESPACES)[number];

/** Loads the six namespace files for a locale and merges them as `{common, home, …}`. */
export async function loadMessages(locale: Locale): Promise<Record<Namespace, Record<string, unknown>>> {
  const entries = await Promise.all(
    NAMESPACES.map(async (ns) => {
      const mod = (await import(`../../messages/${locale}/${ns}.json`)) as { default: Record<string, unknown> };
      return [ns, mod.default] as const;
    }),
  );
  return Object.fromEntries(entries) as Record<Namespace, Record<string, unknown>>;
}
