import type { ReactElement } from 'react';
import { Logo } from '../components/common/Logo';
import styles from './NotFoundPage.module.css';

type Props = {
  title: string;
  description: string;
};

/** Stands in for screens that later steps build (the auth page and the dashboard). */
export function PlaceholderPage({ title, description }: Props): ReactElement {
  return (
    <main className={styles.page}>
      <Logo size={40} />
      <h1 className={styles.title}>{title}</h1>
      <p className={styles.text}>{description}</p>
    </main>
  );
}
