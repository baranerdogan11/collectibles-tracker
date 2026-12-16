'use client';

import { useMoney } from '@/lib/money/MoneyProvider';

export function ClientPrice({ usd }: { usd: number }) {
  const money = useMoney();
  return <>{money(usd)}</>;
}
