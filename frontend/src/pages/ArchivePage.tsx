import type { ReactElement } from 'react';
import { Outlet } from 'react-router';
import { FilterMenu } from '../components/notes/FilterMenu';
import { NotesList } from '../components/notes/NotesList';
import styles from './DashboardPage.module.css';

/** Archived notes: out of the way, but still searchable and editable. */
export function ArchivePage(): ReactElement {
  return (
    <div className={styles.page}>
      <div className={styles.header}>
        <h1 className={styles.heading}>Archive</h1>
        <div className={styles.actions}>
          <FilterMenu />
        </div>
      </div>

      <NotesList
        view="archived"
        empty={{
          title: 'No archived notes',
          body: 'Archive notes you want to keep but don’t need every day. They appear here.',
        }}
      />

      {/* The note editor (/archive/notes/:id). */}
      <Outlet />
    </div>
  );
}
