import type { ReactElement } from 'react';
import styles from './Logo.module.css';

type Props = {
  /** Show the "Inkwell" wordmark next to the mark. */
  withText?: boolean;
  size?: number;
};

/** The Inkwell mark (an ink bottle with a quill), drawn inline so it follows the theme. */
export function Logo({ withText = true, size = 32 }: Props): ReactElement {
  return (
    <span className={styles.logo}>
      <svg viewBox="0 0 64 64" width={size} height={size} aria-hidden="true">
        <rect width="64" height="64" rx="14" fill="var(--color-accent)" />
        <path d="M20 30h24l3 22a4 4 0 0 1-4 4.5H21a4 4 0 0 1-4-4.5z" fill="var(--color-surface)" />
        <rect x="24" y="24" width="16" height="7" rx="2" fill="var(--color-surface)" />
        <path
          d="M21 44c4-3 8 3 12 0s8 3 11 0l1.6 8.2A3 3 0 0 1 42.7 56H21.3a3 3 0 0 1-2.9-3.6z"
          fill="var(--color-accent)"
          opacity="0.85"
        />
        <path d="M33 31C36 20 43 11 52 7c-2 9-8 17-17 24z" fill="var(--color-highlight)" />
      </svg>
      {withText ? (
        <span className={styles.text}>Inkwell</span>
      ) : (
        <span className="visually-hidden">Inkwell</span>
      )}
    </span>
  );
}
