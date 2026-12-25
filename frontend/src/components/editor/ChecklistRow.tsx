import type { ReactElement, ReactNode, KeyboardEvent } from 'react';
import { MAX_CHECKLIST_ITEM_LENGTH, type DraftItem } from '../../utils/checklist';
import { Icon } from '../common/Icon';
import styles from './ChecklistEditor.module.css';

type Props = {
  item: DraftItem;
  onText: (text: string) => void;
  onToggle: () => void;
  onRemove: () => void;
  /** Enter: a new item below. */
  onEnter?: () => void;
  /** Backspace in an empty item. */
  onBackspaceEmpty: () => void;
  /** Up or Down: focus the item above or below. */
  onArrow?: (direction: -1 | 1) => void;
  /** The drag handle, for unticked items. */
  handle?: ReactNode;
};

/** The words screen readers hear for an item. */
export function itemName(item: Pick<DraftItem, 'text'>): string {
  return item.text.trim() || 'empty item';
}

/** One checklist item in the editor: handle, checkbox, text and a delete button. */
export function ChecklistRow({
  item,
  onText,
  onToggle,
  onRemove,
  onEnter,
  onBackspaceEmpty,
  onArrow,
  handle,
}: Props): ReactElement {
  const name = itemName(item);

  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>): void => {
    if (event.key === 'Enter' && !event.nativeEvent.isComposing) {
      event.preventDefault();
      onEnter?.();
    } else if (event.key === 'Backspace' && item.text === '') {
      event.preventDefault();
      onBackspaceEmpty();
    } else if ((event.key === 'ArrowUp' || event.key === 'ArrowDown') && onArrow) {
      event.preventDefault();
      onArrow(event.key === 'ArrowUp' ? -1 : 1);
    }
  };

  return (
    <div className={`${styles.row} ${item.isChecked ? styles.done : ''}`}>
      {handle ?? <span className={styles.handleSpace} />}
      <input
        type="checkbox"
        className={styles.checkbox}
        checked={item.isChecked}
        onChange={onToggle}
        aria-label={item.isChecked ? `Mark not done: ${name}` : `Mark done: ${name}`}
        data-role="check"
      />
      <input
        className={styles.text}
        value={item.text}
        onChange={(event) => onText(event.target.value)}
        onKeyDown={onKeyDown}
        aria-label="List item"
        maxLength={MAX_CHECKLIST_ITEM_LENGTH}
        data-role="text"
      />
      <button
        type="button"
        className={styles.remove}
        onClick={onRemove}
        aria-label={`Delete item: ${name}`}
        title="Delete item"
      >
        <Icon name="close" size={16} />
      </button>
    </div>
  );
}
