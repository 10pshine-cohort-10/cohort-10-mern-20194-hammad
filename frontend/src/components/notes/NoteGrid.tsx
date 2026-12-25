import type { ReactElement } from 'react';
import type { Note, ViewMode } from '../../types/models';
import { NoteCard } from './NoteCard';
import styles from './NoteGrid.module.css';

type Props = {
  notes: Note[];
  /** The list's accessible name. */
  label?: string;
  viewMode?: ViewMode;
  basePath?: string;
  search?: string | undefined;
  highlight?: string | undefined;
  headingLevel?: 2 | 3;
};

/** The class of a list of notes: masonry columns, or a single one in the list view. */
export function noteGridClass(viewMode: ViewMode): string {
  return `${styles.grid} ${viewMode === 'list' ? styles.list : ''}`.trim();
}

/** A responsive masonry grid (CSS columns), so cards of different heights pack tightly. */
export function NoteGrid({
  notes,
  label = 'Notes',
  viewMode = 'grid',
  ...cardProps
}: Props): ReactElement {
  return (
    <ul className={noteGridClass(viewMode)} aria-label={label}>
      {notes.map((note) => (
        <li key={note.id} className={styles.item}>
          <NoteCard note={note} {...cardProps} />
        </li>
      ))}
    </ul>
  );
}

const SKELETON_LINES = [3, 5, 2, 4, 3, 6];

/** Placeholder cards while notes load. Hidden from screen readers, which hear the status. */
export function NoteGridSkeleton({ viewMode = 'grid' }: Pick<Props, 'viewMode'>): ReactElement {
  return (
    <div className={noteGridClass(viewMode)} aria-hidden="true" data-testid="notes-skeleton">
      {SKELETON_LINES.map((lines, index) => (
        <div key={index} className={`${styles.item} ${styles.skeletonCard}`}>
          <span className={`${styles.bar} ${styles.barTitle}`} />
          {Array.from({ length: lines }, (_, line) => (
            <span key={line} className={styles.bar} />
          ))}
        </div>
      ))}
    </div>
  );
}
