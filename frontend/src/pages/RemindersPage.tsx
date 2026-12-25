import type { ReactElement } from 'react';
import { Outlet } from 'react-router';
import { FilterMenu } from '../components/notes/FilterMenu';
import { NotesList } from '../components/notes/NotesList';
import styles from './DashboardPage.module.css';

/** Notes with a reminder: upcoming ones soonest first, then the past ones. */
export function RemindersPage(): ReactElement {
  return (
    <div className={styles.page}>
      <div className={styles.header}>
        <h1 className={styles.heading}>Reminders</h1>
        <div className={styles.actions}>
          <FilterMenu />
        </div>
      </div>

      <NotesList
        view="reminders"
        empty={{
          title: 'No reminders',
          body: 'Choose “Remind me” in a note’s ⋮ menu. Notes with a reminder appear here.',
        }}
      />

      {/* The note editor (/reminders/notes/:id). */}
      <Outlet />
    </div>
  );
}
