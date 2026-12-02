import styles from './RelayLogo.module.css';

/**
 * Relay Dispatch's logo: the hook mark and the "Dispatch." wordmark, drawn from
 * the geometry Relay publishes (relay.shabs.dev). Ink follows `currentColor`, so
 * it reads on light and dark surfaces; the full stop is Relay's signal red.
 */

const RELAY_RED = '#D72638';

export function RelayMark({ size = 18, className }: { size?: number; className?: string }) {
  return (
    <svg
      aria-hidden="true"
      className={className}
      focusable="false"
      height={size * (33.5 / 44)}
      viewBox="10 14 44 33.5"
      width={size}
    >
      <circle cx="17" cy="23" fill="none" r="4.6" stroke="currentColor" strokeWidth="3.4" />
      <path d="M21.6 23 H34 A13 13 0 0 1 47 36" fill="none" stroke="currentColor" strokeWidth="7.2" />
      <rect fill={RELAY_RED} height="7.8" width="7.8" x="43.1" y="39.69" />
    </svg>
  );
}

/** The full logo. `size` is the wordmark's font size in px. */
export function RelayLogo({ size = 16, className }: { size?: number; className?: string }) {
  return (
    <span
      aria-label="Relay Dispatch"
      className={`${styles.logo} ${className || ''}`}
      role="img"
      style={{ fontSize: size }}
    >
      <svg aria-hidden="true" className={styles.sym} focusable="false" viewBox="10 14 44 33.5">
        <circle cx="17" cy="23" fill="none" r="4.6" stroke="currentColor" strokeWidth="3.4" />
        <path d="M21.6 23 H34 A13 13 0 0 1 47 36" fill="none" stroke="currentColor" strokeWidth="7.2" />
        <rect fill={RELAY_RED} height="7.8" width="7.8" x="43.1" y="39.69" />
      </svg>
      Dispatch
      <i aria-hidden="true" className={styles.dot} />
    </span>
  );
}

/** The mark on a soft tile, for list rows and chosen-place cards. */
export function RelayBadge({ size = 40 }: { size?: number }) {
  return (
    <span aria-hidden="true" className={styles.badge} style={{ width: size, height: size }}>
      <RelayMark size={Math.round(size * 0.56)} />
    </span>
  );
}
