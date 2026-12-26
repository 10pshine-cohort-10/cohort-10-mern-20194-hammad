import type { Editor } from '@tiptap/react';
import { useRef, useState, type KeyboardEvent, type ReactElement } from 'react';
import { useNotes } from '../../hooks/useNotes';
import { useToast } from '../../hooks/useToast';
import type { Note } from '../../types/models';
import { Button } from '../common/Button';
import { Icon } from '../common/Icon';
import { ConfirmDialog } from '../common/ConfirmDialog';
import { Modal } from '../common/Modal';
import { LabelChips } from '../notes/LabelChips';
import { NoteActions } from '../notes/NoteActions';
import { ReminderChip } from '../notes/ReminderChip';
import { AiAssist } from './AiAssist';
import { AttachButton } from './AttachButton';
import { Attachments } from './Attachments';
import { ChecklistEditor } from './ChecklistEditor';
import styles from './NoteEditorModal.module.css';
import { RichTextEditor } from './RichTextEditor';
import { useAttachments } from './useAttachments';
import { useNoteDraft } from './useNoteDraft';

type Props = {
  /** The note to edit, or null to create one. */
  note: Note | null;
  /** Called after saving, or when the user leaves without saving. */
  onClose: () => void;
  /** Gets the saved note after its colour, pin or labels change from the editor. */
  onNoteChange?: (note: Note) => void;
};

const MAX_TITLE = 255;

/**
 * Spec Screen 3: create or edit a note, as formatted text or as a checklist ("Show
 * checkboxes" turns each line into an item; "Hide checkboxes" turns them back into lines).
 * Save (or Ctrl/Cmd+S) sends it to the API. Cancel, Esc, the close button and the backdrop
 * leave at once, unless there are unsaved changes; then the user is asked whether to discard
 * them.
 */
export function NoteEditorModal({ note, onClose, onNoteChange }: Props): ReactElement {
  const { createNote, updateNote, setNoteLabels, setReminder } = useNotes();
  const toast = useToast();
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmDiscard, setConfirmDiscard] = useState(false);

  const {
    title,
    setTitle,
    items,
    setItems,
    setContent,
    html,
    textStart,
    isChecklist,
    dirty,
    isEmpty,
    changedElsewhere,
    typeChanged,
    input,
    toggleType,
  } = useNoteDraft(note, saving);

  const files = useAttachments(note, onNoteChange);
  // A new note's files wait until it is saved.
  const unsaved = dirty || (!note && files.pending.length > 0);

  const textEditor = useRef<Editor | null>(null);

  const save = async (): Promise<void> => {
    if (saving) return;
    if (note && !dirty) {
      onClose();
      return;
    }
    if (isEmpty) {
      setError('Add a title or some text first.');
      return;
    }
    setSaving(true);
    setError(null);
    try {
      if (note) await updateNote(note.id, input());
      else {
        const created = await createNote(input());
        // The note is saved now, even if a file fails (a message says so).
        await files.uploadTo(created.id);
      }
      toast.success('Note saved');
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save the note.');
      setSaving(false);
    }
  };

  /** Before archiving or trashing from the editor: keep the changes, then close. */
  const beforeMove = async (): Promise<boolean> => {
    if (saving || !note) return false;
    if (dirty) {
      if (isEmpty) {
        setError('Add a title or some text first.');
        return false;
      }
      setSaving(true);
      try {
        await updateNote(note.id, input());
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Could not save the note.');
        setSaving(false);
        return false;
      }
    }
    onClose();
    return true;
  };

  const removeLabel = async (labelId: string): Promise<void> => {
    if (!note) return;
    const saved = await setNoteLabels(
      note.id,
      note.labels.filter((label) => label.id !== labelId),
    );
    if (saved) onNoteChange?.(saved);
  };

  const removeReminder = async (): Promise<void> => {
    const saved = note && (await setReminder(note.id, null));
    if (saved) onNoteChange?.(saved);
  };

  const requestClose = (): void => {
    if (saving) return;
    if (unsaved) setConfirmDiscard(true);
    else onClose();
  };

  /** Ctrl+S from anywhere in the dialog, including the text editor. */
  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>): void => {
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 's') {
      event.preventDefault();
      void save();
    }
  };

  return (
    <>
      <Modal
        open
        onClose={requestClose}
        title={note ? 'Edit note' : 'New note'}
        hideTitle
        size="lg"
        noteColor={note?.color}
        onKeyDown={onKeyDown}
        footer={
          <div className={styles.footer}>
            {changedElsewhere && (
              <p className={styles.notice} role="status">
                This note was changed in another tab or on another device. Saving replaces that
                version.
              </p>
            )}
            {error && (
              <p className={styles.error} role="alert">
                {error}
              </p>
            )}
            <button
              type="button"
              className={styles.typeToggle}
              onClick={() => {
                setError(null);
                toggleType();
              }}
              aria-label={isChecklist ? 'Hide checkboxes' : 'Show checkboxes'}
              title={isChecklist ? 'Hide checkboxes' : 'Show checkboxes'}
            >
              <Icon name="checklist" size={18} />
            </button>
            <AttachButton
              className={styles.typeToggle}
              full={files.full}
              disabled={saving}
              onFiles={(chosen) => setError(files.add(chosen))}
            />
            {note && (
              <NoteActions
                note={note}
                beforeMove={beforeMove}
                alwaysVisible
                onChanged={onNoteChange}
              />
            )}
            <span className={styles.hint}>Ctrl+S to save</span>
            <Button variant="secondary" onClick={requestClose} disabled={saving}>
              Cancel
            </Button>
            <Button onClick={() => void save()} loading={saving}>
              Save
            </Button>
          </div>
        }
      >
        <div className={styles.body}>
          <div className={styles.titleRow}>
            <input
              className={styles.title}
              value={title}
              onChange={(event) => {
                setTitle(event.target.value);
                setError(null);
              }}
              placeholder="Title"
              aria-label="Title"
              maxLength={MAX_TITLE}
              data-autofocus={note ? undefined : true}
            />
            <AiAssist
              note={note}
              title={title}
              html={html()}
              isChecklist={isChecklist}
              onTitle={(next) => {
                setTitle(next);
                setError(null);
              }}
              // As an edit in the editor, so Ctrl+Z brings the old text back.
              onContent={(next) => textEditor.current?.commands.setContent(next)}
              onNoteChange={onNoteChange}
            />
          </div>
          {isChecklist ? (
            <ChecklistEditor
              items={items}
              onChange={(next) => {
                setItems(next);
                setError(null);
              }}
              autoFocus={note !== null || textStart.version > 0 || typeChanged}
            />
          ) : (
            <RichTextEditor
              key={textStart.version}
              initialContent={textStart.html}
              onChange={(html) => {
                setContent(html);
                setError(null);
              }}
              label="Note"
              placeholder="Take a note…"
              onReady={(editor) => {
                textEditor.current = editor;
                // Editing, or after hiding the checkboxes: put the cursor at the end.
                if (textStart.focus) editor.commands.focus('end');
              }}
            />
          )}
          <Attachments
            attachments={note?.attachments ?? []}
            pending={files.pending}
            disabled={saving}
            onRemove={files.remove}
            onTakeBack={files.takeBack}
          />
          {note?.reminderAt && (
            <ReminderChip reminderAt={note.reminderAt} onRemove={() => void removeReminder()} />
          )}
          {note && (
            <LabelChips labels={note.labels} onRemove={(label) => void removeLabel(label.id)} />
          )}
        </div>
      </Modal>

      <ConfirmDialog
        open={confirmDiscard}
        title="Discard changes?"
        confirmLabel="Discard"
        cancelLabel="Keep editing"
        danger
        onConfirm={() => {
          setConfirmDiscard(false);
          onClose();
        }}
        onCancel={() => setConfirmDiscard(false)}
      >
        Your changes to this note haven’t been saved.
      </ConfirmDialog>
    </>
  );
}
