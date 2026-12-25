import { useState, type KeyboardEvent, type ReactElement, type RefObject } from 'react';
import { useLabels } from '../../hooks/useLabels';
import { useNotes } from '../../hooks/useNotes';
import { useToast } from '../../hooks/useToast';
import type { Label, Note } from '../../types/models';
import { findLabelByName, MAX_LABEL_NAME_LENGTH } from '../../utils/labels';
import { Icon } from '../common/Icon';
import { Popover } from '../common/Popover';
import styles from './LabelPicker.module.css';

type Props = {
  note: Note;
  /** The button it opens from; focus goes back there when it closes. */
  anchorRef: RefObject<HTMLElement | null>;
  onClose: () => void;
  /** Gets the saved note after each change (see NoteActions). */
  onChanged?: (note: Note) => void;
};

const errorText = (err: unknown): string => (err instanceof Error ? err.message : 'Try again.');

/**
 * Picks a note's labels: search the user's labels, tick or untick them (saved at once), or
 * create a new one from the search text, which the note then gets. Render it only while it is
 * open, so each opening starts from the note's labels and an empty search.
 */
export function LabelPicker({ note, anchorRef, onClose, onChanged }: Props): ReactElement {
  const { labels, status, createLabel } = useLabels();
  const { setNoteLabels } = useNotes();
  const toast = useToast();
  const [search, setSearch] = useState('');
  const [creating, setCreating] = useState(false);
  // The ticks are kept here, so quick clicks build on each other before the server answers.
  const [chosen, setChosen] = useState<Label[]>(note.labels);

  const name = search.trim();
  const shown = name
    ? labels.filter((label) => label.name.toLowerCase().includes(name.toLowerCase()))
    : labels;
  const canCreate = name.length > 0 && !findLabelByName(labels, name);
  const noteName = note.title.trim() || 'Untitled note';

  const save = async (next: Label[]): Promise<void> => {
    setChosen(next);
    const saved = await setNoteLabels(note.id, next);
    if (saved) onChanged?.(saved);
    else setChosen(note.labels);
  };

  const toggle = (label: Label, on: boolean): void => {
    void save(on ? [...chosen, label] : chosen.filter((item) => item.id !== label.id));
  };

  const create = async (): Promise<void> => {
    if (!canCreate || creating) return;
    setCreating(true);
    try {
      const label = await createLabel(name);
      setSearch('');
      await save([...chosen, label]);
    } catch (err) {
      toast.error(`Could not create the label. ${errorText(err)}`);
    } finally {
      setCreating(false);
    }
  };

  const onSearchKeyDown = (event: KeyboardEvent<HTMLInputElement>): void => {
    if (event.key !== 'Enter') return;
    event.preventDefault();
    if (canCreate) void create();
    else if (shown.length === 1 && shown[0]) {
      const only = shown[0];
      toggle(only, !chosen.some((item) => item.id === only.id));
    }
  };

  return (
    <Popover
      open
      anchorRef={anchorRef}
      onClose={onClose}
      role="dialog"
      label={`Labels for ${noteName}`}
      trapFocus
    >
      <div className={styles.picker}>
        <p className={styles.heading}>Label note</p>
        <div className={styles.search}>
          <input
            type="text"
            className={styles.input}
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            onKeyDown={onSearchKeyDown}
            placeholder="Enter label name"
            aria-label="Search or create a label"
            maxLength={MAX_LABEL_NAME_LENGTH}
            data-autofocus
          />
          <Icon name="search" size={16} />
        </div>

        {status === 'loading' && <p className={styles.note}>Loading labels…</p>}
        {status === 'ready' && labels.length === 0 && !name && (
          <p className={styles.note}>No labels yet. Type a name to create one.</p>
        )}
        {shown.length > 0 && (
          <ul className={styles.list}>
            {shown.map((label) => {
              const checked = chosen.some((item) => item.id === label.id);
              return (
                <li key={label.id}>
                  <label className={styles.option}>
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={(event) => toggle(label, event.target.checked)}
                    />
                    <span className={styles.name}>{label.name}</span>
                  </label>
                </li>
              );
            })}
          </ul>
        )}
        {canCreate && (
          <button
            type="button"
            className={styles.create}
            onClick={() => void create()}
            disabled={creating}
          >
            <Icon name="plus" size={16} />
            <span>
              Create “<strong>{name}</strong>”
            </span>
          </button>
        )}
      </div>
    </Popover>
  );
}
