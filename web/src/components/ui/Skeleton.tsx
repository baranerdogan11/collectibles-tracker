import styles from './Skeleton.module.css';

type SkeletonProps = { width?: number | string; height: number | string };

/** A shimmering grey block that stands in for content while it loads. */
export function Skeleton({ width = '100%', height }: SkeletonProps) {
  return <span className={styles.skeleton} style={{ width, height }} aria-hidden="true" />;
}
