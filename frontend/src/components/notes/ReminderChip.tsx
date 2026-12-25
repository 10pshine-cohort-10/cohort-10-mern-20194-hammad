import { useEffect, useState, type MouseEvent, type ReactElement } from 'react';
import { formatFullDate } from '../../utils/formatDate';
import { formatReminder } from '../../utils/reminders';
import { Icon } from '../common/Icon';
import styles from './ReminderChip.module.css';

type Props = {
  /** ISO time. */
  reminderAt: string;
  /** Editor: a button that removes the reminder. */
  onRemove?: () => void;
};

const MINUTE = 60_000;

/** A note's reminder time: red once it has passed (also while the page stays open). */
export function ReminderChip({ reminderAt, onRemove }: Props): ReactElement {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), MINUTE / 2);
    return () => clearInterval(timer);
  }, []);
  const overdue = Date.parse(reminderAt) <= now.getTime();

  const remove = (event: MouseEvent<HTMLButtonElement>): void => {
    // The button disappears: keep the keyboard in the dialog.
    event.currentTarget.closest<HTMLElement>('[role="dialog"]')?.focus();
    onRemove?.();
  };

  return (
    <span className={`${styles.chip} ${overdue ? styles.overdue : ''}`}>
      <Icon name="bell" size={12} />
      <span className="visually-hidden">{overdue ? 'Overdue reminder: ' : 'Reminder: '}</span>
      <time dateTime={reminderAt} title={formatFullDate(reminderAt)}>
        {formatReminder(reminderAt, now)}
      </time>
      {onRemove && (
        <button
          type="button"
          className={styles.remove}
          onClick={remove}
          aria-label="Remove reminder"
          title="Remove reminder"
        >
          <Icon name="close" size={12} />
        </button>
      )}
    </span>
  );
}
