import { useCallback, useEffect, useMemo, useRef, type Dispatch, type SetStateAction } from 'react';
import { notesApi } from '../api/notes.api';
import type { ToastApi } from './ToastContext';
import type { Note, NoteColor } from '../types/models';
import type { NotesQuery } from '../utils/notesQuery';
import { errorMessage, MOVES, type MoveOut } from './noteMoves';

export interface NoteActionsApi {
  /*
   * The actions below change the list at once and undo the change if the server refuses.
   * Moving a note out of the list (archive, trash...) also puts it back on failure.
   */
  setPinned: (id: string, isPinned: boolean) => Promise<void>;
  setColor: (id: string, color: NoteColor) => Promise<void>;
  /** Saves the new order of one section (Pinned or Others), given as its note ids. */
  reorderNotes: (orderedIds: string[]) => Promise<void>;
  /** Makes a copy; it appears first on the dashboard. */
  copyNote: (id: string) => Promise<void>;
  /** Archive and trash offer Undo in their toast. */
  archiveNote: (id: string) => Promise<void>;
  unarchiveNote: (id: string) => Promise<void>;
  trashNote: (id: string) => Promise<void>;
  restoreNote: (id: string) => Promise<void>;
  deleteForever: (id: string) => Promise<void>;
  /** Waits for the server, then clears the list. Resolves to false if it failed. */
  emptyTrash: () => Promise<boolean>;
}

type Deps = {
  notes: Note[];
  query: NotesQuery;
  setNotes: Dispatch<SetStateAction<Note[]>>;
  setTotal: Dispatch<SetStateAction<number>>;
  fetchFirstPage: () => void;
  toast: ToastApi;
};

/** The actions on notes, for NotesProvider. Each changes the list at once and rolls back. */
export function useNoteActions({
  notes,
  query,
  setNotes,
  setTotal,
  fetchFirstPage,
  toast,
}: Deps): NoteActionsApi {
  // The latest list and query, read synchronously by the actions (state updaters run later).
  const notesRef = useRef(notes);
  const queryRef = useRef(query);
  useEffect(() => {
    notesRef.current = notes;
    queryRef.current = query;
  }, [notes, query]);

  const replaceNote = useCallback(
    (note: Note) =>
      setNotes((current) => current.map((existing) => (existing.id === note.id ? note : existing))),
    [setNotes],
  );

  /** Puts a note back at its old place, unless the page now lists other notes. */
  const putBack = useCallback(
    (note: Note, index: number, forQuery: NotesQuery) => {
      if (queryRef.current !== forQuery) return;
      setNotes((current) => {
        if (current.some((existing) => existing.id === note.id)) return current;
        const next = [...current];
        next.splice(Math.min(index, next.length), 0, note);
        return next;
      });
      setTotal((count) => count + 1);
    },
    [setNotes, setTotal],
  );

  const moveOut = useCallback(
    async (id: string, { request, done, failed, undo }: MoveOut) => {
      const forQuery = queryRef.current;
      const index = notesRef.current.findIndex((note) => note.id === id);
      // Undefined for a note opened by link that isn't among the loaded ones.
      const removed = notesRef.current[index];

      if (removed) {
        setNotes((current) => current.filter((note) => note.id !== id));
        setTotal((count) => Math.max(0, count - 1));
      }

      try {
        await request(id);
      } catch (err) {
        if (removed) putBack(removed, index, forQuery);
        toast.error(`${failed} ${errorMessage(err)}`);
        return;
      }

      const onUndo = (): void => {
        undo?.(id)
          .then((note) => {
            if (removed) putBack(note, index, forQuery);
          })
          .catch((err: unknown) => toast.error(`Could not undo. ${errorMessage(err)}`));
      };
      toast.success(done, undo ? { action: { label: 'Undo', onClick: onUndo } } : {});
    },
    [putBack, setNotes, setTotal, toast],
  );

  /** Changes one note at once, keeps the server's answer, and reverts on failure. */
  const changeNote = useCallback(
    async (id: string, change: Partial<Note>, request: () => Promise<Note>, failed: string) => {
      const before = notesRef.current.find((note) => note.id === id);
      if (before) replaceNote({ ...before, ...change });
      try {
        const saved = await request();
        if (before) replaceNote(saved);
        return true;
      } catch (err) {
        if (before) replaceNote(before);
        toast.error(`${failed} ${errorMessage(err)}`);
        return false;
      }
    },
    [replaceNote, toast],
  );

  const setPinned = useCallback(
    async (id: string, isPinned: boolean) => {
      const loaded = notesRef.current.some((note) => note.id === id);
      const failed = `Could not ${isPinned ? 'pin' : 'unpin'} the note.`;
      const ok = await changeNote(id, { isPinned }, () => notesApi.setPinned(id, isPinned), failed);
      // Not loaded (opened by link): pinned notes come first, so the first page will have it.
      if (ok && !loaded) fetchFirstPage();
    },
    [changeNote, fetchFirstPage],
  );

  const setColor = useCallback(
    async (id: string, color: NoteColor) => {
      await changeNote(
        id,
        { color },
        () => notesApi.update(id, { color }),
        'Could not change the colour.',
      );
    },
    [changeNote],
  );

  const reorderNotes = useCallback(
    async (orderedIds: string[]) => {
      const before = notesRef.current;
      const byId = new Map(before.map((note) => [note.id, note]));
      const moved = orderedIds.flatMap((id) => byId.get(id) ?? []);
      if (moved.length !== orderedIds.length) return;

      // Negative positions put the section before notes never placed by hand (position 0 or
      // more), including ones on later pages.
      const placed = moved.map((note, index) => ({
        ...note,
        position: index - moved.length,
      }));
      const ids = new Set(orderedIds);
      let next = 0;
      setNotes(before.map((note) => (ids.has(note.id) ? (placed[next++] ?? note) : note)));

      const forQuery = queryRef.current;
      try {
        await notesApi.reorder(placed.map(({ id, position }) => ({ id, position })));
      } catch (err) {
        if (queryRef.current === forQuery) setNotes(before);
        toast.error(`Could not save the new order. ${errorMessage(err)}`);
      }
    },
    [setNotes, toast],
  );

  const copyNote = useCallback(
    async (id: string) => {
      try {
        const copy = await notesApi.copy(id);
        const current = queryRef.current;
        if (Object.keys(current).length === 0) {
          setNotes((list) => [copy, ...list]);
          setTotal((count) => count + 1);
        } else if (!current.view) {
          // Only the server knows whether and where it belongs in a searched or sorted list.
          fetchFirstPage();
        }
        toast.success(current.view ? 'Copy made in Notes' : 'Copy made');
      } catch (err) {
        toast.error(`Could not copy the note. ${errorMessage(err)}`);
      }
    },
    [fetchFirstPage, setNotes, setTotal, toast],
  );

  const emptyTrash = useCallback(async () => {
    try {
      const count = await notesApi.emptyTrash();
      if (queryRef.current.view === 'trash') {
        setNotes([]);
        setTotal(0);
      }
      toast.success(`${count} ${count === 1 ? 'note' : 'notes'} deleted forever`);
      return true;
    } catch (err) {
      toast.error(`Could not empty the trash. ${errorMessage(err)}`);
      return false;
    }
  }, [setNotes, setTotal, toast]);

  return useMemo(
    () => ({
      setPinned,
      setColor,
      reorderNotes,
      copyNote,
      archiveNote: (id: string) => moveOut(id, MOVES.archive),
      unarchiveNote: (id: string) => moveOut(id, MOVES.unarchive),
      trashNote: (id: string) => moveOut(id, MOVES.trash),
      restoreNote: (id: string) => moveOut(id, MOVES.restore),
      deleteForever: (id: string) => moveOut(id, MOVES.deleteForever),
      emptyTrash,
    }),
    [setPinned, setColor, reorderNotes, copyNote, moveOut, emptyTrash],
  );
}
