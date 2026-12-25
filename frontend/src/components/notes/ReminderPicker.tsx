import { useState, type FormEvent, type ReactElement, type RefObject } from 'react';
import { useNotes } from '../../hooks/useNotes';
import type { Note } from '../../types/models';
import { formatReminder, reminderPresets, toLocalInput } from '../../utils/reminders';
import { Button } from '../common/Button';
import { Icon } from '../common/Icon';
import { Popover } from '../common/Popover';
import styles from './ReminderPicker.module.css';

type Props = {
  note: Note;
  /** The button it opens from. */
  anchorRef: RefObject<HTMLButtonElement | null>;
  onClose: () => void;
  /** Gets the saved note. */
  onChanged?: ((note: Note) => void) | undefined;
};

/** Later today, tomorrow, next week or any other time; also removes the reminder. */
export function ReminderPicker({ note, anchorRef, onClose, onChanged }: Props): ReactElement {
  const { setReminder } = useNotes();
  const [now] = useState(() => new Date());
  const presets = reminderPresets(now);
  const [custom, setCustom] = useState(() => {
    const set = note.reminderAt ? new Date(note.reminderAt) : null;
    const start = set && set > now ? set : presets.find(({ label }) => label === 'Tomorrow')?.date;
    return toLocalInput(start ?? now);
  });
  const [error, setError] = useState<string | null>(null);
  const name = note.title.trim() || 'Untitled note';

  const choose = async (when: Date | null): Promise<void> => {
    onClose();
    anchorRef.current?.focus();
    const saved = await setReminder(note.id, when);
    if (saved) onChanged?.(saved);
  };

  const onSubmit = (event: FormEvent): void => {
    event.preventDefault();
    // Local time, as typed.
    const when = new Date(custom);
    if (Number.isNaN(when.getTime())) setError('Choose a date and a time.');
    else if (when <= new Date()) setError('Choose a time in the future.');
    else void choose(when);
  };

  return (
    <Popover
      open
      anchorRef={anchorRef}
      onClose={onClose}
      role="dialog"
      label={`Reminder for ${name}`}
      trapFocus
    >
      <div className={styles.picker}>
        <p className={styles.heading}>Remind me</p>
        {presets.map(({ label, date }) => (
          <button
            key={label}
            type="button"
            className={styles.option}
            onClick={() => void choose(date)}
          >
            <span>{label}</span>
            <span className={styles.time}>{formatReminder(date, now)}</span>
          </button>
        ))}
        {/* noValidate: the messages below instead of the browser's. */}
        <form className={styles.custom} onSubmit={onSubmit} noValidate>
          <label className={styles.customLabel}>
            Pick date and time
            <input
              type="datetime-local"
              className={styles.input}
              value={custom}
              min={toLocalInput(now)}
              onChange={(event) => {
                setCustom(event.target.value);
                setError(null);
              }}
            />
          </label>
          {error && (
            <p className={styles.error} role="alert">
              {error}
            </p>
          )}
          <Button type="submit">Set reminder</Button>
        </form>
        {note.reminderAt && (
          <button type="button" className={styles.option} onClick={() => void choose(null)}>
            <span>Remove reminder</span>
            <Icon name="close" size={16} />
          </button>
        )}
      </div>
    </Popover>
  );
}
