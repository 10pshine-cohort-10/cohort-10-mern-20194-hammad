import type { ReactElement } from 'react';
import { Link } from 'react-router';
import { Logo } from '../components/common/Logo';
import styles from './NotFoundPage.module.css';

export function NotFoundPage(): ReactElement {
  return (
    <main className={styles.page}>
      <Logo size={40} />
      <p className={styles.code} aria-hidden="true">
        404
      </p>
      <h1 className={styles.title}>This page doesn’t exist</h1>
      <p className={styles.text}>
        The link may be broken, or the page may have been moved. Your notes are right where you left
        them.
      </p>
      <Link className={styles.link} to="/">
        Back to my notes
      </Link>
    </main>
  );
}
