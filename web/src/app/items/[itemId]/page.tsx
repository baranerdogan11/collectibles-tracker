import { useTranslations } from 'next-intl';
import { PlaceholderPage } from '@/components/shell/PlaceholderPage';

// Placeholder from T1 (foundation). The Item detail task (T6) replaces this file.
export default function ItemPage() {
  const t = useTranslations('common');
  return <PlaceholderPage title={t('placeholder.itemTitle')} />;
}
