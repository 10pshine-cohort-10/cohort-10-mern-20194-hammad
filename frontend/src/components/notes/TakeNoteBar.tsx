import {
  forwardRef,
  useImperativeHandle,
  useRef,
  useState,
  type FormEvent,
  type KeyboardEvent,
  type ReactElement,
} from 'react';
import { useNotes } from '../../hooks/useNotes';
import { useToast } from '../../hooks/useToast';
import { textToHtml } from '../../utils/textToHtml';
import { Button } from '../common/Button';
import styles from './TakeNoteBar.module.css';

export interface TakeNoteBarHandle {
  /** Opens the bar and puts the cursor in the title. */
  open: () => void;
}

/**
 * "Take a note…": a quick way to add a plain-text note from the dashboard. It collapses back
 * to one line when closed. (The full rich-text editor opens from here in step 10.)
 */
export const TakeNoteBar = forwardRef<TakeNoteBarHandle>(
  function TakeNoteBar(_props, ref): ReactElement {
    const { createNote } = useNotes();
    const toast = useToast();
    const [expanded, setExpanded] = useState(false);
    const [title, setTitle] = useState('');
    const [text, setText] = useState('');
    const [saving, setSaving] = useState(false);
    const titleRef = useRef<HTMLInputElement>(null);
    const textRef = useRef<HTMLTextAreaElement>(null);

    const expand = (focus: 'title' | 'text'): void => {
      setExpanded(true);
      // Wait for the fields to render before focusing.
      requestAnimationFrame(() => {
        if (focus === 'title') titleRef.current?.focus();
        else textRef.current?.focus();
      });
    };

    useImperativeHandle(ref, () => ({ open: () => expand('title') }), []);

    const reset = (): void => {
      setTitle('');
      setText('');
      setExpanded(false);
    };

    const isEmpty = !title.trim() && !text.trim();

    const onSubmit = async (event: FormEvent<HTMLFormElement>): Promise<void> => {
      event.preventDefault();
      if (isEmpty || saving) return;
      setSaving(true);
      try {
        await createNote({ title: title.trim(), content: textToHtml(text) });
        toast.success('Note saved');
        reset();
      } catch (err) {
        toast.error(err instanceof Error ? err.message : 'Could not save the note');
      } finally {
        setSaving(false);
      }
    };

    const onKeyDown = (event: KeyboardEvent<HTMLFormElement>): void => {
      if (event.key === 'Escape' && isEmpty) reset();
    };

    if (!expanded) {
      return (
        <button type="button" className={styles.collapsed} onClick={() => expand('text')}>
          Take a note…
        </button>
      );
    }

    return (
      <form
        className={styles.form}
        onSubmit={(event) => void onSubmit(event)}
        onKeyDown={onKeyDown}
        aria-label="New note"
      >
        <input
          ref={titleRef}
          className={styles.title}
          value={title}
          onChange={(event) => setTitle(event.target.value)}
          placeholder="Title"
          aria-label="Title"
          maxLength={255}
        />
        <textarea
          ref={textRef}
          className={styles.text}
          value={text}
          onChange={(event) => setText(event.target.value)}
          placeholder="Take a note…"
          aria-label="Note"
          rows={3}
        />
        <div className={styles.actions}>
          <Button variant="ghost" onClick={reset} disabled={saving}>
            Cancel
          </Button>
          <Button type="submit" loading={saving} disabled={isEmpty}>
            Save
          </Button>
        </div>
      </form>
    );
  },
);
