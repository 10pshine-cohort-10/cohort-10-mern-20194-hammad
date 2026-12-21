import {
  createContext,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactElement,
  type ReactNode,
} from 'react';
import { notesApi, type NoteInput } from '../api/notes.api';
import { useToast } from '../hooks/useToast';
import type { Note } from '../types/models';
import type { NotesQuery } from '../utils/notesQuery';
import { MOVES, type MoveOut } from './noteMoves';

export type NotesStatus = 'loading' | 'ready' | 'error';

export interface NotesContextValue {
  notes: Note[];
  /** How many notes the server has in total (may be more than are loaded). */
  total: number;
  status: NotesStatus;
  error: string | null;
  loadingMore: boolean;
  /** The search, filters and sorting that `notes` is the answer to. */
  query: NotesQuery;
  /** The query has changed and the new answer isn't here yet; `notes` is still the old one. */
  refreshing: boolean;
  /** Fetches the first page again (also used by "Try again"). */
  reload: () => void;
  loadMore: () => Promise<void>;
  createNote: (input: NoteInput) => Promise<Note>;
  updateNote: (id: string, input: NoteInput) => Promise<Note>;
  /*
   * The actions below change the list at once and undo the change if the server refuses.
   * Moving a note out of the list (archive, trash...) also puts it back on failure.
   */
  setPinned: (id: string, isPinned: boolean) => Promise<void>;
  /** Archive and trash offer Undo in their toast. */
  archiveNote: (id: string) => Promise<void>;
  unarchiveNote: (id: string) => Promise<void>;
  trashNote: (id: string) => Promise<void>;
  restoreNote: (id: string) => Promise<void>;
  deleteForever: (id: string) => Promise<void>;
  /** Waits for the server, then clears the list. Resolves to false if it failed. */
  emptyTrash: () => Promise<boolean>;
}

export const NotesContext = createContext<NotesContextValue | null>(null);

function errorMessage(err: unknown): string {
  return err instanceof Error ? err.message : 'Something went wrong';
}

const NO_QUERY: NotesQuery = {};

type Props = {
  children: ReactNode;
  /** What to list. Pass a stable object: a new one loads the notes again. */
  query?: NotesQuery;
};

/** The logged-in user's notes. Mounted inside the protected layout, so logout clears it. */
export function NotesProvider({ children, query = NO_QUERY }: Props): ReactElement {
  const toast = useToast();
  const [notes, setNotes] = useState<Note[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [status, setStatus] = useState<NotesStatus>('loading');
  const [error, setError] = useState<string | null>(null);
  const [loadingMore, setLoadingMore] = useState(false);
  const [loadedQuery, setLoadedQuery] = useState(query);
  // Ignores answers to requests that a newer reload has replaced.
  const requestId = useRef(0);

  /** Loads the first page. Only sets state when the answer arrives. */
  const fetchFirstPage = useCallback(() => {
    const id = ++requestId.current;
    notesApi
      .list(1, query)
      .then((result) => {
        if (id !== requestId.current) return;
        setNotes(result.items);
        setTotal(result.total);
        setPage(1);
        setLoadedQuery(query);
        setError(null);
        setStatus('ready');
      })
      .catch((err: unknown) => {
        if (id !== requestId.current) return;
        setLoadedQuery(query);
        setError(errorMessage(err));
        setStatus('error');
      });
  }, [query]);

  const reload = useCallback(() => {
    setStatus('loading');
    setError(null);
    fetchFirstPage();
  }, [fetchFirstPage]);

  // Runs at first and whenever the query changes. status starts as 'loading'; after that the
  // old notes stay up until the new ones arrive, so typing a search doesn't flicker.
  useEffect(() => {
    fetchFirstPage();
    const ids = requestId;
    return () => {
      // An answer that arrives after unmount is ignored.
      ids.current++;
    };
  }, [fetchFirstPage]);

  const loadMore = useCallback(async () => {
    const id = requestId.current;
    setLoadingMore(true);
    try {
      const result = await notesApi.list(page + 1, query);
      // The query changed meanwhile: these notes belong to the old list.
      if (id !== requestId.current) return;
      setNotes((current) => {
        // A note created meanwhile may already be in the list.
        const known = new Set(current.map((note) => note.id));
        return [...current, ...result.items.filter((note) => !known.has(note.id))];
      });
      setTotal(result.total);
      setPage(result.page);
    } catch (err) {
      toast.error(`Could not load more notes. ${errorMessage(err)}`);
    } finally {
      setLoadingMore(false);
    }
  }, [page, query, toast]);

  const createNote = useCallback(
    async (input: NoteInput) => {
      const note = await notesApi.create(input);
      if (Object.keys(query).length > 0) {
        // Only the server knows whether and where it belongs in a searched or sorted list.
        fetchFirstPage();
      } else {
        setNotes((current) => [note, ...current]);
        setTotal((count) => count + 1);
      }
      return note;
    },
    [query, fetchFirstPage],
  );

  const updateNote = useCallback(async (id: string, input: NoteInput) => {
    const note = await notesApi.update(id, input);
    setNotes((current) => current.map((existing) => (existing.id === id ? note : existing)));
    return note;
  }, []);

  // The latest list and query, read synchronously by the actions (state updaters run later).
  const notesRef = useRef(notes);
  const queryRef = useRef(query);
  useEffect(() => {
    notesRef.current = notes;
    queryRef.current = query;
  }, [notes, query]);

  /** Puts a note back at its old place, unless the page now lists other notes. */
  const putBack = useCallback((note: Note, index: number, forQuery: NotesQuery) => {
    if (queryRef.current !== forQuery) return;
    setNotes((current) => {
      if (current.some((existing) => existing.id === note.id)) return current;
      const next = [...current];
      next.splice(Math.min(index, next.length), 0, note);
      return next;
    });
    setTotal((count) => count + 1);
  }, []);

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
    [putBack, toast],
  );

  const archiveNote = useCallback((id: string) => moveOut(id, MOVES.archive), [moveOut]);
  const unarchiveNote = useCallback((id: string) => moveOut(id, MOVES.unarchive), [moveOut]);
  const trashNote = useCallback((id: string) => moveOut(id, MOVES.trash), [moveOut]);
  const restoreNote = useCallback((id: string) => moveOut(id, MOVES.restore), [moveOut]);
  const deleteForever = useCallback((id: string) => moveOut(id, MOVES.deleteForever), [moveOut]);

  const setPinned = useCallback(
    async (id: string, isPinned: boolean) => {
      const before = notesRef.current.find((note) => note.id === id);
      if (!before) {
        // Not loaded (opened by link): pinned notes come first, so the first page will have it.
        try {
          await notesApi.setPinned(id, isPinned);
          fetchFirstPage();
        } catch (err) {
          toast.error(`Could not ${isPinned ? 'pin' : 'unpin'} the note. ${errorMessage(err)}`);
        }
        return;
      }
      const replace = (note: Note): void =>
        setNotes((current) => current.map((existing) => (existing.id === id ? note : existing)));

      replace({ ...before, isPinned });
      try {
        replace(await notesApi.setPinned(id, isPinned));
      } catch (err) {
        replace(before);
        toast.error(`Could not ${isPinned ? 'pin' : 'unpin'} the note. ${errorMessage(err)}`);
      }
    },
    [toast, fetchFirstPage],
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
  }, [toast]);

  const value = useMemo<NotesContextValue>(
    () => ({
      notes,
      total,
      status,
      error,
      loadingMore,
      query: loadedQuery,
      refreshing: loadedQuery !== query,
      reload,
      loadMore,
      createNote,
      updateNote,
      setPinned,
      archiveNote,
      unarchiveNote,
      trashNote,
      restoreNote,
      deleteForever,
      emptyTrash,
    }),
    [
      notes,
      total,
      status,
      error,
      loadingMore,
      loadedQuery,
      query,
      reload,
      loadMore,
      createNote,
      updateNote,
      setPinned,
      archiveNote,
      unarchiveNote,
      trashNote,
      restoreNote,
      deleteForever,
      emptyTrash,
    ],
  );

  return <NotesContext.Provider value={value}>{children}</NotesContext.Provider>;
}
