import { useCallback, useEffect, useMemo, useRef, type Dispatch, type SetStateAction } from 'react';
import { notesApi } from '../api/notes.api';
import type { Label, Note } from '../types/models';
import { sortLabels } from '../utils/labels';
import type { NotesQuery } from '../utils/notesQuery';
import { errorMessage } from './noteMoves';
import type { ToastApi } from './ToastContext';

export interface NoteLabelActionsApi {
  /**
   * Gives a note these labels at once, keeps the server's answer and reverts on failure. On a
   * label's page, a note that loses that label leaves the list. Resolves to the saved note, or
   * null if it failed.
   */
  setNoteLabels: (id: string, labels: Label[]) => Promise<Note | null>;
  /** Shows a renamed label's new name on the loaded notes. */
  renameLabelInNotes: (label: Label) => void;
  /** Takes a deleted label off the loaded notes. */
  removeLabelFromNotes: (labelId: string) => void;
}

type Deps = {
  notes: Note[];
  query: NotesQuery;
  setNotes: Dispatch<SetStateAction<Note[]>>;
  setTotal: Dispatch<SetStateAction<number>>;
  toast: ToastApi;
};

/** The label actions on notes, for NotesProvider. */
export function useNoteLabelActions({
  notes,
  query,
  setNotes,
  setTotal,
  toast,
}: Deps): NoteLabelActionsApi {
  const notesRef = useRef(notes);
  const queryRef = useRef(query);
  useEffect(() => {
    notesRef.current = notes;
    queryRef.current = query;
  }, [notes, query]);
  // The newest request per note: an older answer must not undo a newer change.
  const latest = useRef(new Map<string, number>());

  const setNoteLabels = useCallback(
    async (id: string, labels: Label[]) => {
      const request = (latest.current.get(id) ?? 0) + 1;
      latest.current.set(id, request);
      const isLatest = (): boolean => latest.current.get(id) === request;

      const forQuery = queryRef.current;
      const index = notesRef.current.findIndex((note) => note.id === id);
      // Undefined for a note opened by link that isn't among the loaded ones.
      const before = notesRef.current[index];
      const leaves =
        Boolean(forQuery.label) && !labels.some((label) => label.id === forQuery.label);
      const sameList = (): boolean => queryRef.current === forQuery;

      if (before && leaves) {
        setNotes((current) => current.filter((note) => note.id !== id));
        setTotal((count) => Math.max(0, count - 1));
      } else if (before) {
        const optimistic = { ...before, labels: sortLabels(labels) };
        setNotes((current) => current.map((note) => (note.id === id ? optimistic : note)));
      }

      try {
        const saved = await notesApi.setLabels(
          id,
          labels.map((label) => label.id),
        );
        if (before && !leaves && sameList() && isLatest()) {
          setNotes((current) => current.map((note) => (note.id === id ? saved : note)));
        }
        return saved;
      } catch (err) {
        if (before && sameList() && isLatest()) {
          if (leaves) {
            setNotes((current) => {
              if (current.some((note) => note.id === id)) return current;
              const next = [...current];
              next.splice(Math.min(index, next.length), 0, before);
              return next;
            });
            setTotal((count) => count + 1);
          } else {
            setNotes((current) => current.map((note) => (note.id === id ? before : note)));
          }
        }
        toast.error(`Could not change the labels. ${errorMessage(err)}`);
        return null;
      }
    },
    [setNotes, setTotal, toast],
  );

  const renameLabelInNotes = useCallback(
    (renamed: Label) =>
      setNotes((current) =>
        current.map((note) =>
          note.labels.some((label) => label.id === renamed.id)
            ? {
                ...note,
                labels: sortLabels(
                  note.labels.map((label) => (label.id === renamed.id ? renamed : label)),
                ),
              }
            : note,
        ),
      ),
    [setNotes],
  );

  const removeLabelFromNotes = useCallback(
    (labelId: string) =>
      setNotes((current) =>
        current.map((note) =>
          note.labels.some((label) => label.id === labelId)
            ? { ...note, labels: note.labels.filter((label) => label.id !== labelId) }
            : note,
        ),
      ),
    [setNotes],
  );

  return useMemo(
    () => ({ setNoteLabels, renameLabelInNotes, removeLabelFromNotes }),
    [setNoteLabels, renameLabelInNotes, removeLabelFromNotes],
  );
}
