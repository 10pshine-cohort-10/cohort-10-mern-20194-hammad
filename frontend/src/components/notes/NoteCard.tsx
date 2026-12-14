import { memo, type ReactElement } from 'react';
import type { Note } from '../../types/models';
import { formatFullDate, formatNoteDate } from '../../utils/formatDate';
import { Icon } from '../common/Icon';
import styles from './NoteCard.module.css';

type Props = {
  note: Note;
  onDelete: (note: Note) => void;
};

/**
 * One note in the grid: title, a clamped plain-text preview and the last-updated date.
 * The preview uses contentText, so no HTML is rendered here.
 */
export const NoteCard = memo(function NoteCard({ note, onDelete }: Props): ReactElement {
  const title = note.title.trim();
  const label = title || 'Untitled note';
  const titleId = `note-${note.id}-title`;

  return (
    <article className={styles.card} aria-labelledby={titleId}>
      <h2 id={titleId} className={title ? styles.title : 'visually-hidden'}>
        {label}
      </h2>
      {note.contentText && <p className={styles.preview}>{note.contentText}</p>}
      <footer className={styles.footer}>
        <time
          className={styles.date}
          dateTime={note.updatedAt}
          title={formatFullDate(note.updatedAt)}
        >
          {formatNoteDate(note.updatedAt)}
        </time>
        <button
          type="button"
          className={styles.action}
          onClick={() => onDelete(note)}
          aria-label={`Delete note: ${label}`}
          title="Delete"
        >
          <Icon name="trash" size={18} />
        </button>
      </footer>
    </article>
  );
});
