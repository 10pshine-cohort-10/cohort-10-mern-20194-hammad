import { useRef, useState, type ReactElement } from 'react';
import { useNotes } from '../../hooks/useNotes';
import type { Note } from '../../types/models';
import { ConfirmDialog } from '../common/ConfirmDialog';
import { Icon, type IconName } from '../common/Icon';
import { ColorPicker } from './ColorPicker';
import { DownloadMenu } from './DownloadMenu';
import { LabelPicker } from './LabelPicker';
import styles from './NoteActions.module.css';
import { NoteMenu } from './NoteMenu';
import { ReminderPicker } from './ReminderPicker';

type Props = {
  note: Note;
  /**
   * Runs before a note leaves the page (archive, trash...). The editor uses it to save first
   * and to close; returning false cancels the action.
   */
  beforeMove?: () => boolean | Promise<boolean>;
  /** Buttons always visible (the editor) rather than on hover (cards). */
  alwaysVisible?: boolean;
  /**
   * Gets the saved note after a colour or pin change. The editor needs it for a note opened by
   * link that isn't in the list, which the list's own update can't reach.
   */
  onChanged?: (note: Note) => void;
};

type Action = {
  key: string;
  label: string;
  icon: IconName;
  run: () => void;
  pressed?: boolean;
  danger?: boolean;
};

/**
 * The buttons for one note, chosen by where it is: pin, archive and trash on the dashboard;
 * unarchive and trash in the archive; restore and delete forever in the trash.
 */
export function NoteActions({
  note,
  beforeMove,
  alwaysVisible = false,
  onChanged,
}: Props): ReactElement {
  const {
    setPinned,
    setColor,
    copyNote,
    archiveNote,
    unarchiveNote,
    trashNote,
    restoreNote,
    deleteForever,
  } = useNotes();
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [labelsOpen, setLabelsOpen] = useState(false);
  const [reminderOpen, setReminderOpen] = useState(false);
  const [downloadOpen, setDownloadOpen] = useState(false);
  // The label and reminder pickers and the download menu open from the "More" button.
  const menuButtonRef = useRef<HTMLButtonElement>(null);
  const name = note.title.trim() || 'Untitled note';

  const move = (action: (id: string) => Promise<void>) => async (): Promise<void> => {
    if (beforeMove && !(await beforeMove())) return;
    await action(note.id);
  };

  const change = async (request: Promise<Note | null>): Promise<void> => {
    const saved = await request;
    if (saved) onChanged?.(saved);
  };

  let actions: Action[];
  if (note.trashedAt) {
    actions = [
      { key: 'restore', label: 'Restore', icon: 'restore', run: () => void move(restoreNote)() },
      {
        key: 'delete',
        label: 'Delete forever',
        icon: 'trash',
        danger: true,
        run: () => setConfirmDelete(true),
      },
    ];
  } else if (note.isArchived) {
    actions = [
      {
        key: 'unarchive',
        label: 'Unarchive',
        icon: 'unarchive',
        run: () => void move(unarchiveNote)(),
      },
      { key: 'trash', label: 'Delete', icon: 'trash', run: () => void move(trashNote)() },
    ];
  } else {
    // The pin comes last: a pinned note shows it even when the others are hidden, in the corner.
    actions = [
      { key: 'archive', label: 'Archive', icon: 'archive', run: () => void move(archiveNote)() },
      { key: 'trash', label: 'Delete', icon: 'trash', run: () => void move(trashNote)() },
      {
        key: 'pin',
        label: note.isPinned ? 'Unpin' : 'Pin',
        icon: 'pin',
        pressed: note.isPinned,
        run: () => void change(setPinned(note.id, !note.isPinned)),
      },
    ];
  }

  // Notes in the trash can't be changed, so no colour or copy there.
  const editable = note.trashedAt === null;

  return (
    <div className={`${styles.actions} ${alwaysVisible ? styles.visible : ''}`}>
      {editable && (
        <ColorPicker
          value={note.color}
          onChange={(color) => void change(setColor(note.id, color))}
          noteName={name}
          buttonClassName={styles.button}
        />
      )}
      {actions.map((action) => (
        <button
          key={action.key}
          type="button"
          className={`${styles.button} ${action.danger ? styles.danger : ''}`}
          onClick={action.run}
          // The pin button names the note and says whether it is pinned.
          aria-label={action.key === 'pin' ? `Pin note: ${name}` : `${action.label}: ${name}`}
          aria-pressed={action.pressed}
          title={action.label}
        >
          <Icon name={action.icon} size={18} />
        </button>
      ))}
      {editable && (
        <NoteMenu
          noteName={name}
          buttonClassName={styles.button}
          buttonRef={menuButtonRef}
          items={[
            {
              label: note.labels.length > 0 ? 'Change labels' : 'Add label',
              icon: 'label',
              onSelect: () => setLabelsOpen(true),
            },
            {
              label: note.reminderAt ? 'Change reminder' : 'Remind me',
              icon: 'bell',
              onSelect: () => setReminderOpen(true),
            },
            { label: 'Make a copy', icon: 'copy', onSelect: () => void copyNote(note.id) },
            { label: 'Download as…', icon: 'download', onSelect: () => setDownloadOpen(true) },
          ]}
        />
      )}
      {editable && labelsOpen && (
        <LabelPicker
          note={note}
          anchorRef={menuButtonRef}
          onClose={() => setLabelsOpen(false)}
          onChanged={onChanged}
        />
      )}

      {editable && reminderOpen && (
        <ReminderPicker
          note={note}
          anchorRef={menuButtonRef}
          onClose={() => setReminderOpen(false)}
          onChanged={onChanged}
        />
      )}

      {editable && downloadOpen && (
        <DownloadMenu
          note={note}
          anchorRef={menuButtonRef}
          onClose={() => setDownloadOpen(false)}
        />
      )}

      <ConfirmDialog
        open={confirmDelete}
        title="Delete this note forever?"
        confirmLabel="Delete forever"
        danger
        onConfirm={() => {
          setConfirmDelete(false);
          void move(deleteForever)();
        }}
        onCancel={() => setConfirmDelete(false)}
      >
        “{name}” will be deleted for good. This can’t be undone.
      </ConfirmDialog>
    </div>
  );
}
