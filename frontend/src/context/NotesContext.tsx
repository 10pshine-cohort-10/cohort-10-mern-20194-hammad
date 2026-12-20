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

export type NotesStatus = 'loading' | 'ready' | 'error';

export interface NotesContextValue {
  notes: Note[];
  /** How many notes the server has in total (may be more than are loaded). */
  total: number;
  status: NotesStatus;
  error: string | null;
  loadingMore: boolean;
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

type Props = { children: ReactNode };

/** The logged-in user's notes. Mounted inside the protected layout, so logout clears it. */
export function NotesProvider({ children }: Props): ReactElement {
  const toast = useToast();
  const [notes, setNotes] = useState<Note[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [status, setStatus] = useState<NotesStatus>('loading');
  const [error, setError] = useState<string | null>(null);
  const [loadingMore, setLoadingMore] = useState(false);
  // Ignores answers to requests that a newer reload has replaced.
  const requestId = useRef(0);

  /** Loads the first page. Only sets state when the answer arrives. */
  const fetchFirstPage = useCallback(() => {
    const id = ++requestId.current;
    notesApi
      .list(1)
      .then((result) => {
        if (id !== requestId.current) return;
        setNotes(result.items);
        setTotal(result.total);
        setPage(1);
        setStatus('ready');
      })
      .catch((err: unknown) => {
        if (id !== requestId.current) return;
        setError(errorMessage(err));
        setStatus('error');
      });
  }, []);

  const reload = useCallback(() => {
    setStatus('loading');
    setError(null);
    fetchFirstPage();
  }, [fetchFirstPage]);

  // status starts as 'loading', so the first fetch needs no state change up front.
  useEffect(() => {
    fetchFirstPage();
    const ids = requestId;
    return () => {
      // An answer that arrives after unmount is ignored.
      ids.current++;
    };
  }, [fetchFirstPage]);

  const loadMore = useCallback(async () => {
    setLoadingMore(true);
    try {
      const result = await notesApi.list(page + 1);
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
  }, [page, toast]);

  const createNote = useCallback(async (input: NoteInput) => {
    const note = await notesApi.create(input);
    setNotes((current) => [note, ...current]);
    setTotal((count) => count + 1);
    return note;
  }, []);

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
        toast.success('Note deleted');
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
      reload,
      loadMore,
      createNote,
      updateNote,
      deleteNote,
    ],
  );

  return <NotesContext.Provider value={value}>{children}</NotesContext.Provider>;
}
