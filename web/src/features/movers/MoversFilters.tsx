import { useTranslations } from 'next-intl';
import { SegmentedLinks } from '@/components/ui/SegmentedLinks';
import { MOVERS_KINDS, MOVERS_WINDOWS, moversHref, type MoversChoice } from './moversParams';
import styles from './MoversFilters.module.css';

/** The two choices at the top of the screen: 7 or 30 days, and All / Singles / Sealed. They live in the URL. */
export function MoversFilters({ window, kind }: MoversChoice) {
  const t = useTranslations('movers');
  return (
    <div className={styles.filters}>
      <SegmentedLinks
        label={t('window.label')}
        options={MOVERS_WINDOWS.map((w) => ({
          label: t(w === 7 ? 'window.days7' : 'window.days30'),
          href: moversHref({ window: w, kind }),
          active: w === window,
        }))}
      />
      <SegmentedLinks
        label={t('kind.label')}
        options={MOVERS_KINDS.map((k) => ({
          label: t(`kind.${k}`),
          href: moversHref({ window, kind: k }),
          active: k === kind,
        }))}
      />
    </div>
  );
}
