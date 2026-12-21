import { useRef, useState, type KeyboardEvent, type ReactElement } from 'react';
import { LoginForm } from '../components/auth/LoginForm';
import { SignupForm } from '../components/auth/SignupForm';
import { Logo } from '../components/common/Logo';
import styles from './AuthPage.module.css';

type Tab = 'login' | 'signup';

const TABS: { id: Tab; label: string }[] = [
  { id: 'login', label: 'Log in' },
  { id: 'signup', label: 'Sign up' },
];

const HEADINGS: Record<Tab, { title: string; text: string }> = {
  login: { title: 'Welcome back', text: 'Log in to pick up where you left off.' },
  signup: { title: 'Create your account', text: 'Start writing in under a minute.' },
};

/** Split screen: a brand panel and a card with Log in / Sign up tabs. */
export function AuthPage(): ReactElement {
  const [tab, setTab] = useState<Tab>('login');
  const tabRefs = useRef<Record<Tab, HTMLButtonElement | null>>({ login: null, signup: null });

  // Arrow keys move between tabs (WAI-ARIA tabs pattern).
  const onTabKeyDown = (event: KeyboardEvent<HTMLButtonElement>): void => {
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
    event.preventDefault();
    const next: Tab = tab === 'login' ? 'signup' : 'login';
    setTab(next);
    tabRefs.current[next]?.focus();
  };

  const heading = HEADINGS[tab];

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
          <h1 className={styles.title}>{heading.title}</h1>
          <p className={styles.subtitle}>{heading.text}</p>

          <div className={styles.tabs} role="tablist" aria-label="Account">
            {TABS.map(({ id, label }) => (
              <button
                key={id}
                ref={(el) => {
                  tabRefs.current[id] = el;
                }}
                id={`tab-${id}`}
                type="button"
                role="tab"
                aria-selected={tab === id}
                // Only the selected tab's panel is rendered, so only it can be referenced.
                aria-controls={tab === id ? `panel-${id}` : undefined}
                tabIndex={tab === id ? 0 : -1}
                className={`${styles.tab} ${tab === id ? styles.active : ''}`}
                onClick={() => setTab(id)}
                onKeyDown={onTabKeyDown}
              >
                {label}
              </button>
            ))}
          </div>

          <div id={`panel-${tab}`} role="tabpanel" aria-labelledby={`tab-${tab}`}>
            {tab === 'login' ? <LoginForm /> : <SignupForm />}
          </div>
        </div>
      </main>
    </div>
  );
}
