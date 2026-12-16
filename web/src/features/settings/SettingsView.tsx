import { useTranslations } from 'next-intl';
import { GlassCard } from '@/components/ui/GlassCard';
import { CURRENCIES, LOCALES, type Currency, type Locale } from '@/lib/locales';
import { InstallCard } from './InstallCard';
import { PreferenceGroup } from './PreferenceGroup';
import styles from './SettingsView.module.css';

/** The Settings screen. The page reads the saved choices from cookies and hands them in. */
export function SettingsView({ locale, currency }: { locale: Locale; currency: Currency }) {
  const t = useTranslations('settings');

  return (
    <div className={styles.page}>
      <h1 className={styles.title}>{t('title')}</h1>

      <GlassCard>
        <PreferenceGroup
          setting="locale"
          legend={t('language.legend')}
          // Each language is named in itself ("Türkçe", "English"), so a reader can find theirs in either language.
          options={LOCALES.map((value) => ({ value, label: t(`language.${value}`) }))}
          current={locale}
        />
      </GlassCard>

      <GlassCard>
        <PreferenceGroup
          setting="currency"
          legend={t('currency.legend')}
          hint={t('currency.hint')}
          options={CURRENCIES.map((value) => ({ value, label: t(`currency.${value}`) }))}
          current={currency}
        />
      </GlassCard>

      <InstallCard />

      <GlassCard as="section" aria-labelledby="theme-title" className={styles.info}>
        <h2 id="theme-title" className={styles.heading}>
          {t('theme.title')}
        </h2>
        <p className={styles.muted}>{t('theme.body')}</p>
      </GlassCard>

      <GlassCard as="section" aria-labelledby="about-title" className={styles.info}>
        <h2 id="about-title" className={styles.heading}>
          {t('about.title')}
        </h2>
        <p className={styles.muted}>{t('about.body')}</p>
      </GlassCard>
    </div>
  );
}
