import type { ReactElement } from 'react';
import type { Note } from '../../types/models';
import { NoteCard } from './NoteCard';
import styles from './NoteGrid.module.css';

type Props = {
  notes: Note[];
  onDelete: (note: Note) => void;
  search?: string | undefined;
  highlight?: string | undefined;
};

/** A responsive masonry grid (CSS columns), so cards of different heights pack tightly. */
export function NoteGrid({ notes, onDelete, search, highlight }: Props): ReactElement {
  return (
    <ul className={styles.grid} aria-label="Notes">
      {notes.map((note) => (
        <li key={note.id} className={styles.item}>
          <NoteCard note={note} onDelete={onDelete} search={search} highlight={highlight} />
        </li>
      ))}
    </ul>
  );
}

const SKELETON_LINES = [3, 5, 2, 4, 3, 6];

/** Placeholder cards while notes load. Hidden from screen readers, which hear the status. */
export function NoteGridSkeleton(): ReactElement {
  return (
    <div className={styles.grid} aria-hidden="true" data-testid="notes-skeleton">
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
