import type { ReactElement, ReactNode } from 'react';
import styles from './EmptyState.module.css';

type Props = {
  title: string;
  children?: ReactNode;
  /** A button or link, e.g. "Create your first note". */
  action?: ReactNode;
};

/** Shown instead of a list that has nothing in it. */
export function EmptyState({ title, children, action }: Props): ReactElement {
  return (
    <section className={styles.empty} aria-label={title}>
      <svg viewBox="0 0 120 96" width="120" height="96" aria-hidden="true" className={styles.art}>
        <rect x="18" y="10" width="70" height="80" rx="8" fill="var(--color-surface)" />
        <rect
          x="18"
          y="10"
          width="70"
          height="80"
          rx="8"
          fill="none"
          stroke="var(--color-border-strong)"
          strokeWidth="2"
        />
        <path
          d="M32 32h42M32 46h42M32 60h26"
          stroke="var(--color-border-strong)"
          strokeWidth="4"
          strokeLinecap="round"
        />
        <path d="M78 70c8-12 18-22 30-28-4 12-14 22-27 31z" fill="var(--color-highlight)" />
      </svg>
      <h2 className={styles.title}>{title}</h2>
      {children && <p className={styles.text}>{children}</p>}
      {action}
    </section>
  );
}
