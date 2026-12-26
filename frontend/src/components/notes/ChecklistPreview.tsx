import type { ReactElement } from 'react';
import { Link, type To } from 'react-router';
import { useNotes } from '../../hooks/useNotes';
import type { Note } from '../../types/models';
import { splitChecklist } from '../../utils/checklist';
import { HighlightText } from '../common/HighlightText';
import styles from './ChecklistPreview.module.css';

/** How many unticked items a card shows. */
export const CARD_ITEMS = 8;

type Props = {
  note: Note;
  /** Where the item texts open the note; none for notes in the trash. */
  to?: To | undefined;
  /** Search words to mark. */
  highlight?: string | undefined;
};

/**
 * A checklist note's first unticked items on its card, with checkboxes that tick an item right
 * away, then how many more items and how many ticked ones there are.
 */
export function ChecklistPreview({ note, to, highlight }: Props): ReactElement | null {
  const { setChecklistItem } = useNotes();
  const items = [...note.checklist].sort((a, b) => a.position - b.position);
  const { open, done } = splitChecklist(items);
  const shown = open.slice(0, CARD_ITEMS);
  const more = open.length - shown.length;
  if (items.length === 0) return null;

  const summary = [
    more > 0 && `+ ${more} more`,
    done.length > 0 && `${done.length} completed ${done.length === 1 ? 'item' : 'items'}`,
  ].filter(Boolean);

  return (
    <div className={styles.checklist}>
      {shown.length > 0 && (
        <ul className={styles.items}>
          {shown.map((item) => (
            <li key={item.id} className={styles.item}>
              <input
                type="checkbox"
                className={styles.checkbox}
                checked={false}
                // Notes in the trash can't change.
                disabled={!to}
                onChange={() => void setChecklistItem(note.id, item.id, true)}
                aria-label={`Mark done: ${item.text}`}
              />
              {to ? (
                // A second way into the note for the mouse; the card's own link is the one for
                // keyboards and screen readers.
                <Link
                  to={to}
                  className={styles.text}
                  tabIndex={-1}
                  aria-hidden="true"
                  draggable={false}
                >
                  <HighlightText text={item.text} query={highlight} />
                </Link>
              ) : (
                <span className={styles.text}>{item.text}</span>
              )}
            </li>
          ))}
        </ul>
      )}
      {summary.length > 0 && <p className={styles.summary}>{summary.join(' · ')}</p>}
    </div>
  );
}
