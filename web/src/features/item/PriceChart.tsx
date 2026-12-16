'use client';

import { useLocale, useTranslations } from 'next-intl';
import { useMemo } from 'react';
import {
  Line,
  LineChart,
  ReferenceArea,
  ReferenceDot,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { History } from '@/lib/api/types';
import { formatDate } from '@/lib/format';
import { isLocale, type Locale } from '@/lib/locales';
import { useMoney } from '@/lib/money/MoneyProvider';
import { chartDomain, toChartPoints, zoneBands, type ChartPoint, type Zone } from './chartData';
import styles from './PriceChart.module.css';

type PriceChartProps = {
  history: History;
  /** False for an item too new (or too cheap) to read: then the usual range is not drawn. */
  showZones: boolean;
};

const CHART_HEIGHT = 240;
const ZONE_CLASS: Record<Zone, string | undefined> = { good: styles.zoneGood, fair: styles.zoneFair, pricey: styles.zonePricey };
// Recharts writes the tick colour inline, so it is handed over here, still as a token.
const TICK = { fill: 'var(--text-muted)', fontSize: 'var(--text-xs)' };
const ZONE_LABEL = { good: 'zoneGood', fair: 'zoneFair', pricey: 'zonePricey' } as const;

const tickFormats = new Map<string, Intl.DateTimeFormat>();
function tickDate(iso: string, locale: Locale, short: boolean): string {
  const key = `${locale}|${short}`;
  let fmt = tickFormats.get(key);
  if (!fmt) {
    fmt = new Intl.DateTimeFormat(
      locale,
      short ? { day: 'numeric', month: 'short', timeZone: 'UTC' } : { month: 'short', year: 'numeric', timeZone: 'UTC' },
    );
    tickFormats.set(key, fmt);
  }
  return fmt.format(new Date(`${iso}T00:00:00Z`));
}

/** True when a priced day has no priced day right before or after it. */
function isolated(points: ChartPoint[], i: number): boolean {
  return points[i]?.price != null && points[i - 1]?.price == null && points[i + 1]?.price == null;
}

/** Four evenly spaced price labels, minus any that would read the same once formatted ("$0.24", "$0.24"). */
function priceTicks([min, max]: [number, number], money: (usd: number) => string): number[] {
  const ticks = [0, 1, 2, 3].map((i) => min + ((max - min) * i) / 3);
  return ticks.filter((tick, i) => i === 0 || money(tick) !== money(ticks[i - 1]!));
}

/** The price line with the usual range drawn as good deal / fair / pricey zones, the typical price and big moves. */
export function PriceChart({ history, showZones }: PriceChartProps) {
  const t = useTranslations('item.chart');
  const money = useMoney();
  const raw = useLocale();
  const locale: Locale = isLocale(raw) ? raw : 'en';

  const points = useMemo(() => toChartPoints(history.start_date, history.prices), [history.start_date, history.prices]);
  const usual = showZones ? history.usual_range : null;
  const domain = chartDomain(history.prices, usual);

  if (!domain) return <p className={styles.empty}>{t('empty')}</p>;

  const priced = points.filter((p): p is ChartPoint & { price: number } => p.price !== null);
  const prices = priced.map((p) => p.price);
  // chartDomain is only non-null when at least one day has a price, so these exist.
  const firstDay = priced[0]!.date;
  const lastDay = priced[priced.length - 1]!.date;
  const summary = t('summary', {
    start: formatDate(firstDay, locale),
    end: formatDate(lastDay, locale),
    low: money(Math.min(...prices)),
    high: money(Math.max(...prices)),
  });
  const bigMoves = priced.filter((p) => history.big_moves.includes(p.date));
  const zones = zoneBands(domain, usual);
  // Day + month for a few months of prices; month + year when the line covers longer.
  const shortTicks = points.length <= 120;
  const yTicks = priceTicks(domain, money);
  // Room for the longest price label (about 7.5 px a character at the 12 px axis font).
  const axisWidth = Math.min(110, 12 + Math.ceil(7.5 * money(domain[1]).length));

  return (
    <div className={styles.chart}>
      <figure className={styles.figure} role="img" aria-label={summary}>
        <ResponsiveContainer width="100%" height={CHART_HEIGHT} initialDimension={{ width: 320, height: CHART_HEIGHT }}>
          <LineChart data={points} margin={{ top: 8, right: 0, bottom: 0, left: 0 }} accessibilityLayer={false}>
            {zones.map((band) => (
              <ReferenceArea
                key={band.zone}
                y1={band.y1}
                y2={band.y2}
                ifOverflow="hidden"
                shape={({ x, y, width, height }) => (
                  <rect data-zone={band.zone} className={ZONE_CLASS[band.zone]} x={x} y={y} width={width} height={height} />
                )}
              />
            ))}
            {usual && (
              <ReferenceLine
                y={usual.typical}
                shape={({ x1, y1, x2, y2 }) => (
                  <line data-typical className={styles.typical} x1={x1} y1={y1} x2={x2} y2={y2} />
                )}
              />
            )}
            <XAxis
              dataKey="date"
              tickFormatter={(iso: string) => tickDate(iso, locale, shortTicks)}
              minTickGap={32}
              tick={TICK}
              tickLine={false}
              axisLine={false}
            />
            <YAxis
              orientation="right"
              domain={domain}
              tickFormatter={(usd: number) => money(usd)}
              ticks={yTicks}
              width={axisWidth}
              tick={TICK}
              tickLine={false}
              axisLine={false}
            />
            <Tooltip content={(props) => <ChartTooltip active={props.active} payload={props.payload} locale={locale} money={money} />} cursor={false} />
            <Line
              type="linear"
              dataKey="price"
              stroke="currentColor"
              strokeWidth={2}
              // A day with no priced neighbour makes no line, so it gets a dot or it would be invisible.
              dot={(dot: { cx?: number; cy?: number; index: number }) =>
                isolated(points, dot.index) && dot.cx !== undefined && dot.cy !== undefined ? (
                  <circle key={dot.index} data-lone-price className={styles.loneDot} cx={dot.cx} cy={dot.cy} r={3} />
                ) : (
                  <g key={dot.index} />
                )
              }
              connectNulls={false}
              isAnimationActive={false}
              className={styles.line}
            />
            {bigMoves.map((p) => (
              <ReferenceDot
                key={p.date}
                x={p.date}
                y={p.price}
                shape={({ cx, cy }: { cx?: number; cy?: number }) => (
                  <circle data-big-move className={styles.bigMove} cx={cx} cy={cy} r={4} />
                )}
              />
            ))}
          </LineChart>
        </ResponsiveContainer>
      </figure>
      {(usual || bigMoves.length > 0) && (
        <ul className={styles.legend} aria-label={t('legendLabel')}>
          {zones.map((band) => (
            <li key={band.zone}>
              <span className={`${styles.swatch} ${ZONE_CLASS[band.zone]}`} aria-hidden="true" />
              {t(ZONE_LABEL[band.zone])}
            </li>
          ))}
          {usual && (
            <li>
              <span className={styles.dash} aria-hidden="true" />
              {t('typical')}
            </li>
          )}
          {bigMoves.length > 0 && (
            <li>
              <span className={styles.dot} aria-hidden="true" />
              {t('bigMove')}
            </li>
          )}
        </ul>
      )}
    </div>
  );
}

type ChartTooltipProps = {
  active?: boolean;
  payload?: ReadonlyArray<{ payload?: unknown }>;
  locale: Locale;
  money: (usd: number) => string;
};

function ChartTooltip({ active, payload, locale, money }: ChartTooltipProps) {
  const point = payload?.[0]?.payload as ChartPoint | undefined;
  if (!active || !point || point.price === null) return null;
  return (
    <div className={styles.tooltip}>
      <span className={styles.tooltipDate}>{formatDate(point.date, locale)}</span>
      <span className={styles.tooltipPrice}>{money(point.price)}</span>
    </div>
  );
}
