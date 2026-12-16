import type { Metadata } from 'next';
import { getHealth } from '@/lib/api/client';
import { getMoney } from '@/lib/money/getMoney';
import { ClientPrice } from './ClientPrice';

// Reviewer-only page (not in the nav): proves the chain app server → API client → API (the mock in tests)
// and the money formatting on both sides. Text here is developer data, not app copy, so it is not in messages.
export const metadata: Metadata = { title: 'API check', robots: { index: false, follow: false } };

const SAMPLE_USD = 812;

export default async function DevApiPage() {
  const [health, money] = await Promise.all([getHealth().catch(() => null), getMoney()]);
  return (
    <main>
      <h1>API check</h1>
      <dl>
        <dt>Prices as of</dt>
        <dd data-testid="price-date">{health?.price_date ?? 'API unreachable'}</dd>
        <dt>$812 on the server</dt>
        <dd data-testid="server-price">{money(SAMPLE_USD)}</dd>
        <dt>$812 in the browser</dt>
        <dd data-testid="client-price">
          <ClientPrice usd={SAMPLE_USD} />
        </dd>
      </dl>
    </main>
  );
}
