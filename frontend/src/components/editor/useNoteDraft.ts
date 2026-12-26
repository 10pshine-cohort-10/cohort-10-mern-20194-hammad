import { useState } from 'react';
import type { NoteInput } from '../../api/notes.api';
import type { Note, NoteType } from '../../types/models';
import {
  draftToHtml,
  htmlToDraft,
  sameChecklist,
  toChecklistInput,
  toDraft,
  type DraftItem,
} from '../../utils/checklist';

/** What the editor edits. */
interface Body {
  title: string;
  content: string;
  type: NoteType;
  items: DraftItem[];
}

function bodyOf(note: Note | null): Body {
  return {
    title: note?.title ?? '',
    content: note?.content ?? '',
    type: note?.type ?? 'text',
    items: toDraft(note?.checklist ?? []),
  };
}

const sameBody = (a: Body, b: Body): boolean =>
  a.title === b.title &&
  a.type === b.type &&
  (a.type === 'checklist' ? sameChecklist(a.items, b.items) : a.content === b.content);

export interface NoteDraft {
  title: string;
  setTitle: (title: string) => void;
  items: DraftItem[];
  setItems: (items: DraftItem[]) => void;
  setContent: (html: string) => void;
  /** The text as HTML; a checklist's items as lines. */
  html: () => string;
  /** The text editor starts again from this HTML when the version changes. */
  textStart: { html: string; version: number; focus: boolean };
  isChecklist: boolean;
  /** Has unsaved changes. */
  dirty: boolean;
  isEmpty: boolean;
  /** The note was changed in another tab after these unsaved changes were begun. */
  changedElsewhere: boolean;
  typeChanged: boolean;
  /** What to save. A text note sends its type only when it was a checklist before. */
  input: () => NoteInput;
  /** Turns lines into checklist items, or items into lines. */
  toggleType: () => void;
}

/**
 * The editor's unsaved version of a note. When the note changes in another tab, a draft without
 * changes follows it; one with changes is kept, and `changedElsewhere` says so.
 */
export function useNoteDraft(note: Note | null, saving: boolean): NoteDraft {
  // The version the draft started from.
  const [base, setBase] = useState(() => bodyOf(note));
  const [draft, setDraft] = useState(base);
  const [textStart, setTextStart] = useState({
    html: base.content,
    version: 0,
    focus: note !== null,
  });

  const dirty = !sameBody(draft, base);
  // While saving, the note changes because of this editor.
  const latest = saving ? base : bodyOf(note);
  const outdated = !sameBody(latest, base);
  if (outdated && !dirty) {
    setBase(latest);
    setDraft(latest);
    // The user may be somewhere else in the dialog: don't take the focus.
    setTextStart((start) => ({ html: latest.content, version: start.version + 1, focus: false }));
  }

  const { title, content, type, items } = draft;
  const isChecklist = type === 'checklist';
  const change = (changes: Partial<Body>): void =>
    setDraft((current) => ({ ...current, ...changes }));

  return {
    title,
    setTitle: (next) => change({ title: next }),
    items,
    setItems: (next) => change({ items: next }),
    setContent: (html) => change({ content: html }),
    html: () => (isChecklist ? draftToHtml(items) : content),
    textStart,
    isChecklist,
    dirty,
    isEmpty: !title.trim() && (isChecklist ? toChecklistInput(items).length === 0 : !content),
    changedElsewhere: outdated && dirty,
    typeChanged: type !== base.type,
    input: () =>
      isChecklist
        ? { title: title.trim(), type, checklist: toChecklistInput(items) }
        : { title: title.trim(), content, ...(type !== base.type && { type }) },
    toggleType: () => {
      if (isChecklist) {
        const html = draftToHtml(items);
        change({ content: html, type: 'text' });
        setTextStart((start) => ({ html, version: start.version + 1, focus: true }));
      } else {
        change({ items: htmlToDraft(content), type: 'checklist' });
      }
    },
  };
}
