import type { MouseEvent, ReactElement } from 'react';
import { Link } from 'react-router';
import type { Label } from '../../types/models';
import { labelPath } from '../../utils/noteViews';
import { Icon } from '../common/Icon';
import styles from './LabelChips.module.css';

type Props = {
  labels: Label[];
  /** Editor: each chip gets a remove button. Otherwise each chip opens its label's page. */
  onRemove?: (label: Label) => void;
};

/**
 * The removed chip's button disappears: give focus to the next chip's (or the previous one's),
 * or to the dialog around it, so the keyboard isn't left on the page behind.
 */
function moveFocusFrom(button: HTMLElement): void {
  const item = button.closest('li');
  const neighbour = (item?.nextElementSibling ?? item?.previousElementSibling)?.querySelector(
    'button',
  );
  if (neighbour) neighbour.focus();
  else button.closest<HTMLElement>('[role="dialog"]')?.focus();
}

/** A note's labels as small chips. Nothing when it has none. */
export function LabelChips({ labels, onRemove }: Props): ReactElement | null {
  if (labels.length === 0) return null;
  const remove = (label: Label) => (event: MouseEvent<HTMLButtonElement>) => {
    moveFocusFrom(event.currentTarget);
    onRemove?.(label);
  };
  return (
    <ul className={styles.chips} aria-label="Labels">
      {labels.map((label) => (
        <li key={label.id} className={styles.chip}>
          {onRemove ? (
            <>
              <span className={styles.name}>{label.name}</span>
              <button
                type="button"
                className={styles.remove}
                onClick={remove(label)}
                aria-label={`Remove label: ${label.name}`}
                title="Remove label"
              >
                <Icon name="close" size={12} />
              </button>
            </>
          ) : (
            <Link
              to={labelPath(label.id)}
              className={styles.name}
              draggable={false}
              title={`Notes labelled ${label.name}`}
            >
              {label.name}
            </Link>
          )}
        </li>
      ))}
    </ul>
  );
}
