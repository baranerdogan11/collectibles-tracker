import { useTranslations } from 'next-intl';
import { PlaceholderPage } from '@/components/shell/PlaceholderPage';

// Placeholder from T1 (foundation). The Home screen's task replaces this file.
export default function HomePage() {
  const t = useTranslations('common');
  return <PlaceholderPage title={t('nav.home')} />;
}
