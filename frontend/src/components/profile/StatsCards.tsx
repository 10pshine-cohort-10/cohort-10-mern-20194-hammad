import { useCallback, useEffect, useState, type ReactElement } from 'react';
import { usersApi } from '../../api/users.api';
import type { NoteStats } from '../../types/models';
import { Button } from '../common/Button';
import { Spinner } from '../common/Spinner';
import styles from './Profile.module.css';

const CARDS: { key: keyof NoteStats; label: string }[] = [
  { key: 'total', label: 'Notes' },
  { key: 'pinned', label: 'Pinned' },
  { key: 'archived', label: 'Archived' },
  { key: 'trashed', label: 'In trash' },
  { key: 'labels', label: 'Labels' },
  { key: 'reminders', label: 'Reminders' },
  { key: 'checklists', label: 'Checklists' },
];

export function StatsCards(): ReactElement {
  const [stats, setStats] = useState<NoteStats | null>(null);
  const [failed, setFailed] = useState(false);

  const load = useCallback(
    () =>
      usersApi.stats().then(
        (loaded) => setStats(loaded),
        () => setFailed(true),
      ),
    [],
  );

  useEffect(() => {
    void load();
  }, [load]);

  const retry = (): void => {
    setFailed(false);
    void load();
  };

  return (
    <section className={styles.card} aria-labelledby="stats-heading">
      <h2 id="stats-heading" className={styles.heading}>
        Your notes in numbers
      </h2>
      {failed && (
        <div className={styles.statsError} role="alert">
          <p>Your stats couldn’t be loaded.</p>
          <Button variant="secondary" size="sm" onClick={retry}>
            Try again
          </Button>
        </div>
      )}
      {!failed && !stats && <Spinner label="Loading your stats" />}
      {stats && (
        <dl className={styles.stats}>
          {CARDS.map(({ key, label }) => (
            <div key={key} className={styles.stat}>
              <dt>{label}</dt>
              <dd>{stats[key]}</dd>
            </div>
          ))}
        </dl>
      )}
    </section>
  );
}
