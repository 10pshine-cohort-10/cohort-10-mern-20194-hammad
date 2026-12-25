import type { ReactElement, ReactNode } from 'react';
import { useLocation, useNavigate } from 'react-router';
import { useNotes } from '../../hooks/useNotes';
import { useTheme } from '../../hooks/useTheme';
import { isNarrowed } from '../../utils/notesQuery';
import { labelPath, VIEW_PATHS, type NoteView } from '../../utils/noteViews';
import { Button } from '../common/Button';
import { Icon } from '../common/Icon';
import { EmptyState } from './EmptyState';
import { NoteGrid, NoteGridSkeleton } from './NoteGrid';
import { SortableNoteGrid } from './SortableNoteGrid';
import styles from './NotesList.module.css';

type Props = {
  view: NoteView;
  /** A label's page: its notes, opened at /labels/:id/notes/:noteId. */
  label?: string;
  /** Shown when the view has no notes at all (not just none matching a search). */
  empty: { title: string; body: string; action?: ReactNode };
};

/**
 * The notes of one page, in every state: loading, error, empty, no results, and the grid with
 * "Load more". On the dashboard, pinned notes get their own section.
 */
export function NotesList({ view, label, empty }: Props): ReactElement {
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
    reorderNotes,
  } = useNotes();
  const { viewMode } = useTheme();
  const navigate = useNavigate();
  const { search } = useLocation();
  const basePath = label ? labelPath(label) : VIEW_PATHS[view];
  // Just switched pages: the notes still belong to the last one.
  const loading =
    status === 'loading' || (query.view ?? 'active') !== view || query.label !== label;
  const narrowed = isNarrowed(query);
  const pinned = view === 'active' ? notes.filter((note) => note.isPinned) : [];
  const others = pinned.length > 0 ? notes.filter((note) => !note.isPinned) : notes;
  const gridProps = { basePath, search, highlight: query.q, viewMode };
  // Drag-and-drop only where the notes are shown in their manual order, all of them.
  const canReorder =
    view !== 'trash' && view !== 'reminders' && !label && !narrowed && !query.sort && !query.order;

  const grid = (list: typeof notes, label: string, headingLevel: 2 | 3): ReactElement =>
    canReorder ? (
      <SortableNoteGrid
        notes={list}
        label={label}
        headingLevel={headingLevel}
        onReorder={(ids) => void reorderNotes(ids)}
        {...gridProps}
      />
    ) : (
      <NoteGrid notes={list} label={label} headingLevel={headingLevel} {...gridProps} />
    );

  return (
    <section
      className={`${styles.content} ${viewMode === 'list' ? styles.listView : ''}`}
      aria-busy={loading || refreshing}
    >
      <p className="visually-hidden" role="status">
        {loading && 'Loading notes'}
        {!loading &&
          status === 'ready' &&
          `${total} ${total === 1 ? 'note' : 'notes'}${narrowed ? ' found' : ''}`}
      </p>

      {loading && <NoteGridSkeleton viewMode={viewMode} />}

      {!loading && status === 'error' && (
        <div className={styles.error} role="alert">
          <h2 className={styles.errorTitle}>Your notes couldn’t be loaded</h2>
          <p>{error}</p>
          <Button variant="secondary" icon={<Icon name="refresh" size={18} />} onClick={reload}>
            Try again
          </Button>
        </div>
      )}

      {!loading && status === 'ready' && notes.length === 0 && narrowed && (
        <EmptyState
          title={query.q ? `No results for “${query.q}”` : 'No notes match these filters'}
          action={
            <Button variant="secondary" onClick={() => void navigate(basePath)}>
              Show all notes
            </Button>
          }
        >
          {query.q ? 'Check the spelling, or try a shorter word.' : 'Try other filters.'}
        </EmptyState>
      )}

      {!loading && status === 'ready' && notes.length === 0 && !narrowed && (
        <EmptyState title={empty.title} action={empty.action}>
          {empty.body}
        </EmptyState>
      )}

      {!loading && status === 'ready' && notes.length > 0 && (
        <>
          {pinned.length > 0 ? (
            <>
              <h2 className={styles.sectionTitle}>Pinned</h2>
              {grid(pinned, 'Pinned notes', 3)}
              {others.length > 0 && (
                <>
                  <h2 className={styles.sectionTitle}>Others</h2>
                  {grid(others, 'Other notes', 3)}
                </>
              )}
            </>
          ) : (
            grid(notes, 'Notes', 2)
          )}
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
  );
}
