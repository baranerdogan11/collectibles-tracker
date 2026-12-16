import { HomeScreen } from '@/features/home/HomeScreen';
import { toMoverRow } from '@/features/home/moverRow';
import { getHealth, getMovers } from '@/lib/api/server';
import { formatDate } from '@/lib/format';
import { getMoney } from '@/lib/money/getMoney';
import { getPrefs } from '@/lib/prefs';

/** How many risers and fallers Home shows; the Movers screen has the full list. */
const HOME_MOVERS = 5;

// Home ("/"). It lives in the (home) route group so its loading.tsx and error.tsx apply to Home only;
// the brackets keep "(home)" out of the URL.
//
// The price date is a nice-to-have: if /health fails, Home shows without it. The movers are the screen,
// so if /movers fails the error goes to error.tsx (glass card, "Try again", search still reachable).
export default async function HomePage() {
  const [health, movers, money, { locale }] = await Promise.all([
    getHealth().catch(() => null),
    getMovers({ window: 7, limit: HOME_MOVERS }),
    getMoney(),
    getPrefs(),
  ]);
  const priceDate = health?.price_date ? formatDate(health.price_date, locale) : null;
  return (
    <HomeScreen
      priceDate={priceDate}
      risers={movers.risers.map((mover) => toMoverRow(mover, money))}
      fallers={movers.fallers.map((mover) => toMoverRow(mover, money))}
    />
  );
}
