import { useCallback, useState, type ReactElement } from 'react';
import { Link, Outlet, useLocation, useNavigate } from 'react-router';
import { Button } from '../components/common/Button';
import { ConfirmDialog } from '../components/common/ConfirmDialog';
import { Icon } from '../components/common/Icon';
import { EmptyState } from '../components/notes/EmptyState';
import { FilterMenu } from '../components/notes/FilterMenu';
import { NoteGrid, NoteGridSkeleton } from '../components/notes/NoteGrid';
import { useNotes } from '../hooks/useNotes';
import type { Note } from '../types/models';
import { isNarrowed } from '../utils/notesQuery';
import styles from './DashboardPage.module.css';

/** Spec Screen 2: the user's notes, with a way to add one. */
export function DashboardPage(): ReactElement {
  const {
    notes,
    total,
    status,
    error,
    loadingMore,
    query,
    refreshing,
    reload,
    loadMore,
    deleteNote,
  } = useNotes();
  const navigate = useNavigate();
  const { search } = useLocation();
  const narrowed = isNarrowed(query);
  const [pendingDelete, setPendingDelete] = useState<Note | null>(null);

  const askDelete = useCallback((note: Note) => setPendingDelete(note), []);

  const confirmDelete = (): void => {
    if (pendingDelete) void deleteNote(pendingDelete.id);
    setPendingDelete(null);
  };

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

      <section className={styles.content} aria-busy={status === 'loading' || refreshing}>
        <p className="visually-hidden" role="status">
          {status === 'loading' && 'Loading notes'}
          {status === 'ready' &&
            `${total} ${total === 1 ? 'note' : 'notes'}${narrowed ? ' found' : ''}`}
        </p>

        {status === 'loading' && <NoteGridSkeleton />}

        {status === 'error' && (
          <div className={styles.error} role="alert">
            <h2 className={styles.errorTitle}>Your notes couldn’t be loaded</h2>
            <p>{error}</p>
            <Button variant="secondary" icon={<Icon name="refresh" size={18} />} onClick={reload}>
              Try again
            </Button>
          </div>
        )}

        {status === 'ready' && notes.length === 0 && narrowed && (
          <EmptyState
            title={query.q ? `No results for “${query.q}”` : 'No notes match these filters'}
            action={
              <Button variant="secondary" onClick={() => void navigate('/')}>
                Show all notes
              </Button>
            }
          >
            {query.q ? 'Check the spelling, or try a shorter word.' : 'Try other filters.'}
          </EmptyState>
        )}

        {status === 'ready' && notes.length === 0 && !narrowed && (
          <EmptyState
            title="No notes yet"
            action={
              <Button icon={<Icon name="plus" size={18} />} onClick={newNote}>
                Create your first note
              </Button>
            }
          >
            Notes you add appear here. Capture an idea, a list or a plan.
          </EmptyState>
        )}

        {status === 'ready' && notes.length > 0 && (
          <>
            <NoteGrid notes={notes} onDelete={askDelete} search={search} highlight={query.q} />
            {notes.length < total && (
              <div className={styles.more}>
                <Button variant="secondary" loading={loadingMore} onClick={() => void loadMore()}>
                  Load more notes
                </Button>
              </div>
            )}
          </>
        )}
      </section>

      <ConfirmDialog
        open={pendingDelete !== null}
        title="Delete this note?"
        confirmLabel="Delete"
        danger
        onConfirm={confirmDelete}
        onCancel={() => setPendingDelete(null)}
      >
        “{pendingDelete?.title.trim() || 'Untitled note'}” will be deleted permanently.
      </ConfirmDialog>

      {/* The note editor (/notes/new, /notes/:id). */}
      <Outlet />
    </div>
  );
}
