import { memo, useMemo, type ReactElement } from 'react';
import { Link } from 'react-router';
import type { Note } from '../../types/models';
import { formatFullDate, formatNoteDate } from '../../utils/formatDate';
import { sanitizePreviewHtml } from '../../utils/sanitizeHtml';
import { HighlightText } from '../common/HighlightText';
import { Icon } from '../common/Icon';
import styles from './NoteCard.module.css';

type Props = {
  note: Note;
  onDelete: (note: Note) => void;
  /** The dashboard's query string, kept in the URL while the editor is open. */
  search?: string | undefined;
  /** Search words to mark in the title. */
  highlight?: string | undefined;
};

/**
 * One note in the grid: title, a formatted preview (sanitized again with DOMPurify, links
 * flattened to text) and the last-updated date. The title and preview open the editor.
 */
export const NoteCard = memo(function NoteCard({
  note,
  onDelete,
  search = '',
  highlight,
}: Props): ReactElement {
  const title = note.title.trim();
  const label = title || 'Untitled note';
  const titleId = `note-${note.id}-title`;
  const preview = useMemo(() => sanitizePreviewHtml(note.content), [note.content]);

  return (
    <article className={styles.card} aria-labelledby={titleId}>
      <Link
        to={{ pathname: `/notes/${note.id}`, search }}
        className={styles.open}
        aria-label={`Open note: ${label}`}
      >
        <h2 id={titleId} className={title ? styles.title : 'visually-hidden'}>
          {title ? <HighlightText text={title} query={highlight} /> : label}
        </h2>
        {preview && (
          // Safe: sanitizePreviewHtml (DOMPurify) allows formatting tags only.
          <div className={styles.preview} dangerouslySetInnerHTML={{ __html: preview }} />
        )}
      </Link>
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
