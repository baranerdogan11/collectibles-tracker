'use client';

import { useTranslations } from 'next-intl';
import { ItemRow } from '@/components/ui/ItemRow';
import type { SearchResult } from '@/lib/api/types';
import { useMoney } from '@/lib/money/MoneyProvider';
import styles from './SearchResults.module.css';

/** "Skyridge · 146/144 · Reverse Holofoil", leaving out whatever the API doesn't know. */
export function resultSubtitle({ set_name, number, variant }: SearchResult): string {
  return [set_name, number, variant].filter(Boolean).join(' · ');
}

/** Where a result goes: the item page, opened on the variant that was found. */
export function resultHref({ item_id, variant_id }: SearchResult): string {
  return `/items/${encodeURIComponent(item_id)}?variant=${encodeURIComponent(variant_id)}`;
}

/** The found items as tappable rows, with a count above them. */
export function SearchResults({ results }: { results: SearchResult[] }) {
  const t = useTranslations('search');
  const money = useMoney();
  return (
    <>
      <p className={styles.count}>{t('results.count', { count: results.length })}</p>
      <ul className={styles.list} aria-label={t('results.label')}>
        {results.map((result) => (
          <li key={result.variant_id}>
            <ItemRow
              href={resultHref(result)}
              imageUrl={result.image_url}
              kind={result.kind}
              name={result.name}
              subtitle={resultSubtitle(result)}
              price={money(result.market)}
            />
          </li>
        ))}
      </ul>
    </>
  );
}
