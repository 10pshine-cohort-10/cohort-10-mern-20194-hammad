import type { ReactElement } from 'react';
import styles from './Spinner.module.css';

type Props = {
  size?: 'sm' | 'md' | 'lg';
  /** Read by screen readers. Pass null when a parent already announces the loading state. */
  label?: string | null;
};

export function Spinner({ size = 'md', label = 'Loading' }: Props): ReactElement {
  return (
    <span
      className={`${styles.spinner} ${styles[size]}`}
      {...(label === null ? { 'aria-hidden': true } : { role: 'status', 'aria-label': label })}
    />
  );
}
