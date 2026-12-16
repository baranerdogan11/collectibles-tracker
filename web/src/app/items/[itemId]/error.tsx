'use client';

import { useTranslations } from 'next-intl';
import { ErrorState } from '@/components/ui/ErrorState';

type ItemErrorProps = {
  error: Error & { digest?: string };
  /** Next.js 16: asks the server for the page again (reset alone would only redraw the same failure). */
  retry: () => void;
};

/** The API failed or was too slow: a glass card with "Try again", never a blank page or a stack trace. */
export default function ItemError({ retry }: ItemErrorProps) {
  const t = useTranslations('item.error');
  const tc = useTranslations('common.state');
  return <ErrorState titleAs="h1" title={t('title')} body={tc('errorBody')} onRetry={retry} />;
}
