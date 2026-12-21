import type { ReactElement } from 'react';
import { Link, Outlet, useLocation, useNavigate } from 'react-router';
import { Button } from '../components/common/Button';
import { Icon } from '../components/common/Icon';
import { FilterMenu } from '../components/notes/FilterMenu';
import { NotesList } from '../components/notes/NotesList';
import styles from './DashboardPage.module.css';

/** Spec Screen 2: the user's notes, pinned ones first, with a way to add one. */
export function DashboardPage(): ReactElement {
  const navigate = useNavigate();
  const { search } = useLocation();

  const newNote = (): void => {
    void navigate({ pathname: '/notes/new', search });
  };

  return (
    <div className={styles.page}>
      <div className={styles.header}>
        <h1 className={styles.heading}>Notes</h1>
        <div className={styles.actions}>
          <FilterMenu />
          <Button icon={<Icon name="plus" size={18} />} onClick={newNote}>
            New note
          </Button>
        </div>
      </div>

      <Link to={{ pathname: '/notes/new', search }} className={styles.takeNote}>
        Take a note…
      </Link>

      <NotesList
        view="active"
        empty={{
          title: 'No notes yet',
          body: 'Notes you add appear here. Capture an idea, a list or a plan.',
          action: (
            <Button icon={<Icon name="plus" size={18} />} onClick={newNote}>
              Create your first note
            </Button>
          ),
        }}
      />

      {/* The note editor (/notes/new, /notes/:id). */}
      <Outlet />
    </div>
  );
}
