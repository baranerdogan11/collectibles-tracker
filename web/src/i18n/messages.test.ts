import { describe, expect, it } from 'vitest';
import { loadMessages, NAMESPACES } from './messages';

function keyPaths(value: unknown, prefix = ''): string[] {
  if (value === null || typeof value !== 'object') return [prefix];
  return Object.entries(value).flatMap(([k, v]) => keyPaths(v, prefix ? `${prefix}.${k}` : k));
}

describe('messages', () => {
  it('loads all six namespaces for each language', async () => {
    for (const locale of ['en', 'tr'] as const) {
      const messages = await loadMessages(locale);
      expect(Object.keys(messages).sort()).toEqual([...NAMESPACES].sort());
    }
  });

  it('has every English key in Turkish and the other way round', async () => {
    const [en, tr] = await Promise.all([loadMessages('en'), loadMessages('tr')]);
    for (const ns of NAMESPACES) {
      expect(keyPaths(tr[ns]).sort(), `namespace ${ns}`).toEqual(keyPaths(en[ns]).sort());
    }
  });
});
