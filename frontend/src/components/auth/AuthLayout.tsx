import type { ReactElement, ReactNode } from 'react';
import { Logo } from '../common/Logo';
import styles from './AuthLayout.module.css';

type Props = { title: string; text: ReactNode; children: ReactNode };

/** Split screen of the pages around logging in: a brand panel and a card. */
export function AuthLayout({ title, text, children }: Props): ReactElement {
  return (
    <div className={styles.page}>
      <aside className={styles.brand}>
        <div className={styles.brandLogo}>
          <Logo size={40} />
        </div>
        <div className={styles.pitch}>
          <h2 className={styles.tagline}>A quiet place for your thoughts.</h2>
          <p className={styles.blurb}>
            Write rich notes, pin what matters, and find anything in seconds.
          </p>
        </div>
        <p className={styles.footnote}>Inkwell notes</p>
      </aside>

      <main className={styles.main}>
        <div className={styles.card}>
          <div className={styles.mobileLogo}>
            <Logo size={36} />
          </div>
          <h1 className={styles.title}>{title}</h1>
          <p className={styles.subtitle}>{text}</p>
          {children}
        </div>
      </main>
    </div>
  );
}
