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
  /** Removes the note at once and puts it back if the server refuses. */
  deleteNote: (id: string) => Promise<void>;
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

  // The latest list, read synchronously by deleteNote (a state updater may run later).
  const notesRef = useRef(notes);
  useEffect(() => {
    notesRef.current = notes;
  }, [notes]);

  const deleteNote = useCallback(
    async (id: string) => {
      const index = notesRef.current.findIndex((note) => note.id === id);
      const removed = notesRef.current[index];
      if (!removed) return;

      setNotes((current) => current.filter((note) => note.id !== id));
      setTotal((count) => Math.max(0, count - 1));

      try {
        await notesApi.remove(id);
        toast.success('Note moved to trash');
      } catch (err) {
        // Put the note back where it was.
        setNotes((current) => {
          if (current.some((note) => note.id === id)) return current;
          const next = [...current];
          next.splice(Math.min(index, next.length), 0, removed);
          return next;
        });
        setTotal((count) => count + 1);
        toast.error(`Could not delete the note. ${errorMessage(err)}`);
      }
    },
    [toast],
  );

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
      deleteNote,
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
      deleteNote,
    ],
  );

  return <NotesContext.Provider value={value}>{children}</NotesContext.Provider>;
}
