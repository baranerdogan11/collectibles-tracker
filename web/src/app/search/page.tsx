import { useTranslations } from 'next-intl';
import { PlaceholderPage } from '@/components/shell/PlaceholderPage';

// Placeholder from T1 (foundation). The Search screen's task replaces this file.
export default function SearchPage() {
  const t = useTranslations('common');
  return <PlaceholderPage title={t('nav.search')} />;
}
