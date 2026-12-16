import styles from './Backdrop.module.css';

/** The dark gradient with three blurred colour orbs that the glass sits on. Purely decorative. */
export function Backdrop() {
  return (
    <div className={styles.backdrop} aria-hidden="true" data-testid="backdrop">
      <span className={`${styles.orb} ${styles.orb1}`} />
      <span className={`${styles.orb} ${styles.orb2}`} />
      <span className={`${styles.orb} ${styles.orb3}`} />
    </div>
  );
}
