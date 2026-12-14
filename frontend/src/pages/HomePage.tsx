import { useState, type ReactElement } from 'react';
import { Button } from '../components/common/Button';
import { Logo } from '../components/common/Logo';
import { useAuth } from '../hooks/useAuth';
import styles from './NotFoundPage.module.css';

/** Temporary home screen until the dashboard arrives (step 9). */
export function HomePage(): ReactElement {
  const { user, logout } = useAuth();
  const [leaving, setLeaving] = useState(false);

  const onLogout = (): void => {
    setLeaving(true);
    void logout();
  };

  return (
    <main className={styles.page}>
      <Logo size={40} />
      <h1 className={styles.title}>Hello, {user?.name}</h1>
      <p className={styles.text}>Your notes dashboard arrives in the next steps.</p>
      <Button variant="secondary" onClick={onLogout} loading={leaving}>
        Log out
      </Button>
    </main>
  );
}
