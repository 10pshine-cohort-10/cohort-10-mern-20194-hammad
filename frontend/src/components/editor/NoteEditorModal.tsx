import { useState, type KeyboardEvent, type ReactElement } from 'react';
import type { NoteInput } from '../../api/notes.api';
import { useNotes } from '../../hooks/useNotes';
import { useToast } from '../../hooks/useToast';
import type { Note, NoteType } from '../../types/models';
import {
  draftToHtml,
  htmlToDraft,
  sameChecklist,
  toChecklistInput,
  toDraft,
  type DraftItem,
} from '../../utils/checklist';
import { Button } from '../common/Button';
import { Icon } from '../common/Icon';
import { ConfirmDialog } from '../common/ConfirmDialog';
import { Modal } from '../common/Modal';
import { LabelChips } from '../notes/LabelChips';
import { NoteActions } from '../notes/NoteActions';
import { ReminderChip } from '../notes/ReminderChip';
import { ChecklistEditor } from './ChecklistEditor';
import styles from './NoteEditorModal.module.css';
import { RichTextEditor } from './RichTextEditor';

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
  const initialTitle = note?.title ?? '';
  const initialContent = note?.content ?? '';
  const initialType: NoteType = note?.type ?? 'text';
  const [initialItems] = useState(() => toDraft(note?.checklist ?? []));
  const [title, setTitle] = useState(initialTitle);
  const [content, setContent] = useState(initialContent);
  const [type, setType] = useState(initialType);
  const [items, setItems] = useState<DraftItem[]>(initialItems);
  // The text editor starts again from this HTML after the checkboxes are hidden.
  const [textStart, setTextStart] = useState({ html: initialContent, version: 0 });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmDiscard, setConfirmDiscard] = useState(false);

  const isChecklist = type === 'checklist';
  const dirty =
    title !== initialTitle ||
    type !== initialType ||
    (isChecklist ? !sameChecklist(items, initialItems) : content !== initialContent);
  const isEmpty = !title.trim() && (isChecklist ? toChecklistInput(items).length === 0 : !content);

  /** What to save. A text note sends its type only when it was a checklist before. */
  const input = (): NoteInput =>
    isChecklist
      ? { title: title.trim(), type, checklist: toChecklistInput(items) }
      : { title: title.trim(), content, ...(type !== initialType && { type }) };

  const toggleType = (): void => {
    setError(null);
    if (isChecklist) {
      const html = draftToHtml(items);
      setContent(html);
      setTextStart((start) => ({ html, version: start.version + 1 }));
      setType('text');
    } else {
      setItems(htmlToDraft(content));
      setType('checklist');
    }
  };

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
      else await createNote(input());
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
    if (dirty) setConfirmDiscard(true);
    else onClose();
  };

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
        footer={
          <div className={styles.footer}>
            {error && (
              <p className={styles.error} role="alert">
                {error}
              </p>
            )}
            <button
              type="button"
              className={styles.typeToggle}
              onClick={toggleType}
              aria-label={isChecklist ? 'Hide checkboxes' : 'Show checkboxes'}
              title={isChecklist ? 'Hide checkboxes' : 'Show checkboxes'}
            >
              <Icon name="checklist" size={18} />
            </button>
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
        {/* Ctrl+S from anywhere in the dialog, including the editor. */}
        <div className={styles.body} onKeyDown={onKeyDown}>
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
          {isChecklist ? (
            <ChecklistEditor
              items={items}
              onChange={(next) => {
                setItems(next);
                setError(null);
              }}
              autoFocus={note !== null || textStart.version > 0 || initialType !== type}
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
                // Editing, or after hiding the checkboxes: put the cursor at the end.
                if (note || textStart.version > 0) editor.commands.focus('end');
              }}
            />
          )}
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
