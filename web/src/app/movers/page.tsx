import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { MOVERS_PER_LIST } from '@/features/movers/MoverList';
import { MoversView } from '@/features/movers/MoversView';
import { parseMoversParams } from '@/features/movers/moversParams';
import { getMovers } from '@/lib/api/server';
import { getMoney } from '@/lib/money/getMoney';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('movers');
  return { title: t('title') };
}

type MoversPageProps = { searchParams: Promise<Record<string, string | string[] | undefined>> };

// Movers: the biggest risers and fallers over 7 or 30 days, for all items, singles or sealed.
// If the API fails, getMovers throws and ./error.tsx shows the error card.
export default async function MoversPage({ searchParams }: MoversPageProps) {
  const { window, kind } = parseMoversParams(await searchParams);
  const [movers, money] = await Promise.all([
    getMovers({ window, kind: kind === 'all' ? undefined : kind, limit: MOVERS_PER_LIST }),
    getMoney(),
  ]);
  return <MoversView window={window} kind={kind} movers={movers} money={money} />;
}
