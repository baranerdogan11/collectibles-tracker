import { useTranslations } from 'next-intl';
import { PlaceholderPage } from '@/components/shell/PlaceholderPage';

// Placeholder from T1 (foundation). The Movers screen's task replaces this file.
export default function MoversPage() {
  const t = useTranslations('common');
  return <PlaceholderPage title={t('nav.movers')} />;
}
