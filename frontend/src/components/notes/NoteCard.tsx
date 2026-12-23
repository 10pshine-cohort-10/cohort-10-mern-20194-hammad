import { memo, useMemo, type ReactElement, type ReactNode } from 'react';
import { Link } from 'react-router';
import type { Note } from '../../types/models';
import { formatFullDate, formatNoteDate } from '../../utils/formatDate';
import { sanitizePreviewHtml } from '../../utils/sanitizeHtml';
import { HighlightText } from '../common/HighlightText';
import { LabelChips } from './LabelChips';
import styles from './NoteCard.module.css';
import { NoteActions } from './NoteActions';

type Props = {
  note: Note;
  /** Where the card opens the editor, e.g. "/archive". Notes in the trash don't open. */
  basePath?: string;
  /** The page's query string, kept in the URL while the editor is open. */
  search?: string | undefined;
  /** Search words to mark in the title. */
  highlight?: string | undefined;
  /** h3 when the grid sits under a "Pinned" or "Others" heading. */
  headingLevel?: 2 | 3;
  /** The keyboard handle for drag-and-drop, when the grid can be reordered. */
  dragHandle?: ReactNode;
};

function purgeText(days: number | undefined): string {
  if (days === undefined) return 'In the trash';
  if (days <= 0) return 'Deleted tonight';
  return `Deleted in ${days} ${days === 1 ? 'day' : 'days'}`;
}

/**
 * One note in the grid: title, a formatted preview (sanitized again with DOMPurify, links
 * flattened to text), the date and the note's actions. The title and preview open the editor.
 */
export const NoteCard = memo(function NoteCard({
  note,
  basePath = '/',
  search = '',
  highlight,
  headingLevel = 2,
  dragHandle,
}: Props): ReactElement {
  const title = note.title.trim();
  const label = title || 'Untitled note';
  const titleId = `note-${note.id}-title`;
  const preview = useMemo(() => sanitizePreviewHtml(note.content), [note.content]);
  const Heading = headingLevel === 3 ? 'h3' : 'h2';
  const inTrash = note.trashedAt !== null;

  const body = (
    <>
      <Heading id={titleId} className={title ? styles.title : 'visually-hidden'}>
        {title ? <HighlightText text={title} query={highlight} /> : label}
      </Heading>
      {preview && (
        // Safe: sanitizePreviewHtml (DOMPurify) allows formatting tags only.
        <div className={styles.preview} dangerouslySetInnerHTML={{ __html: preview }} />
      )}
    </>
  );

  return (
    <article className={styles.card} aria-labelledby={titleId} data-note-color={note.color}>
      {inTrash ? (
        // Notes in the trash can't be edited, so they don't open.
        <div className={styles.open}>{body}</div>
      ) : (
        <Link
          to={{ pathname: `${basePath.replace(/\/$/, '')}/notes/${note.id}`, search }}
          className={styles.open}
          aria-label={`Open note: ${label}`}
          // The card is dragged by drag-and-drop, not the browser's own link dragging.
          draggable={false}
        >
          {body}
        </Link>
      )}
      {note.labels.length > 0 && (
        <div className={styles.labels}>
          <LabelChips labels={note.labels} />
        </div>
      )}
      <footer className={styles.footer}>
        {inTrash ? (
          <span className={styles.date}>{purgeText(note.daysUntilPurge)}</span>
        ) : (
          <time
            className={styles.date}
            dateTime={note.updatedAt}
            title={formatFullDate(note.updatedAt)}
          >
            {formatNoteDate(note.updatedAt)}
          </time>
        )}
        <div className={styles.tools}>
          {dragHandle}
          <NoteActions note={note} />
        </div>
      </footer>
    </article>
  );
});
