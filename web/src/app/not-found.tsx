import { getTranslations } from 'next-intl/server';
import { Button } from '@/components/ui/Button';
import { EmptyState } from '@/components/ui/EmptyState';

export default async function NotFound() {
  const t = await getTranslations('common');
  return <EmptyState titleAs="h1" title={t('notFound.title')} action={<Button href="/">{t('nav.home')}</Button>} />;
}
