import { getTranslations } from 'next-intl/server';
import { Button } from '@/components/ui/Button';
import { EmptyState } from '@/components/ui/EmptyState';

/** An item id the API doesn't know. */
export default async function ItemNotFound() {
  const t = await getTranslations('item.notFound');
  return <EmptyState titleAs="h1" title={t('title')} body={t('body')} action={<Button href="/search">{t('search')}</Button>} />;
}
