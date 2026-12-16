'use client';

import { useState } from 'react';
import { Button } from '@/components/ui/Button';
import { EmptyState } from '@/components/ui/EmptyState';
import { ErrorState } from '@/components/ui/ErrorState';
import { GlassCard } from '@/components/ui/GlassCard';
import { ItemRow } from '@/components/ui/ItemRow';
import { ItemThumb } from '@/components/ui/ItemThumb';
import { LockBadge } from '@/components/ui/LockBadge';
import { LockedPanel } from '@/components/ui/LockedPanel';
import { PriceChange } from '@/components/ui/PriceChange';
import { SegmentedLinks } from '@/components/ui/SegmentedLinks';
import { Skeleton } from '@/components/ui/Skeleton';
import styles from './DevUiGallery.module.css';

export function DevUiGallery() {
  const [retries, setRetries] = useState(0);
  return (
    <div className={styles.gallery}>
      <h1 className={styles.title}>UI parts</h1>

      <section className={styles.section} aria-label="GlassCard">
        <h2 className={styles.label}>GlassCard</h2>
        <GlassCard padding="sm">padding sm</GlassCard>
        <GlassCard padding="md">padding md</GlassCard>
        <GlassCard padding="lg">padding lg</GlassCard>
      </section>

      <section className={styles.section} aria-label="Button">
        <h2 className={styles.label}>Button</h2>
        <div className={styles.row}>
          <Button>Primary</Button>
          <Button variant="ghost">Ghost</Button>
          <Button href="/dev/ui" variant="ghost">
            Link button
          </Button>
          <Button disabled>Disabled</Button>
        </div>
      </section>

      <section className={styles.section} aria-label="PriceChange">
        <h2 className={styles.label}>PriceChange</h2>
        <div className={styles.row}>
          <PriceChange change={0.042} />
          <PriceChange change={-0.031} />
          <PriceChange change={0} />
          <PriceChange change={null} />
        </div>
      </section>

      <section className={styles.section} aria-label="ItemThumb">
        <h2 className={styles.label}>ItemThumb</h2>
        <div className={styles.row}>
          <ItemThumb src={null} alt="Single card" kind="single" size={48} />
          <ItemThumb src={null} alt="Sealed product" kind="sealed" size={96} />
          <ItemThumb src={null} alt="Unknown kind" size={96} />
          <ItemThumb src="/does-not-exist.jpg" alt="Broken image" kind="single" size={96} />
        </div>
      </section>

      <section className={styles.section} aria-label="ItemRow">
        <h2 className={styles.label}>ItemRow</h2>
        <GlassCard padding="sm" className={styles.stack}>
          <ItemRow
            href="/items/1"
            imageUrl={null}
            kind="sealed"
            name="Pokémon Center Elite Trainer Box Scarlet & Violet Prismatic Evolutions"
            subtitle="SV: Prismatic Evolutions · Sealed"
            price="$1,284.99"
            change={0.123}
          />
          <ItemRow
            href="/items/2"
            imageUrl={null}
            kind="single"
            name="Charizard ex"
            subtitle="Obsidian Flames · 125/197"
            price="$81.20"
            change={-0.046}
          />
        </GlassCard>
      </section>

      <section className={styles.section} aria-label="SegmentedLinks">
        <h2 className={styles.label}>SegmentedLinks</h2>
        <SegmentedLinks
          label="Window"
          options={[
            { label: '7 days', href: '/dev/ui', active: true },
            { label: '30 days', href: '/dev/ui?w=30', active: false },
          ]}
        />
      </section>

      <section className={styles.section} aria-label="LockBadge and LockedPanel">
        <h2 className={styles.label}>LockBadge · LockedPanel</h2>
        <div className={styles.row}>
          <LockBadge />
        </div>
        <LockedPanel title="30/90-day forecast" />
      </section>

      <section className={styles.section} aria-label="Skeleton">
        <h2 className={styles.label}>Skeleton</h2>
        <GlassCard className={styles.stack}>
          <Skeleton width="60%" height={20} />
          <Skeleton height={14} />
          <Skeleton width={120} height={14} />
        </GlassCard>
      </section>

      <section className={styles.section} aria-label="EmptyState">
        <h2 className={styles.label}>EmptyState</h2>
        <EmptyState title="No matches for “xyz”" body="Check the spelling or try a set name." />
      </section>

      <section className={styles.section} aria-label="ErrorState">
        <h2 className={styles.label}>ErrorState (retried {retries}×)</h2>
        <ErrorState onRetry={() => setRetries((n) => n + 1)} />
      </section>
    </div>
  );
}
