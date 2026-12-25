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
import { errorMessage } from './noteMoves';
import { useChecklistActions, type ChecklistActionsApi } from './useChecklistActions';
import { useNoteActions, type NoteActionsApi } from './useNoteActions';
import { useNoteLabelActions, type NoteLabelActionsApi } from './useNoteLabelActions';
import { useReminderActions, type ReminderActionsApi } from './useReminderActions';

export type NotesStatus = 'loading' | 'ready' | 'error';

export interface NotesContextValue
  extends NoteActionsApi, NoteLabelActionsApi, ChecklistActionsApi, ReminderActionsApi {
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
}

export const NotesContext = createContext<NotesContextValue | null>(null);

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
      // On a label's page, a new note gets that label.
      const note = await notesApi.create(
        query.label ? { ...input, labelIds: [query.label] } : input,
      );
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

  const actions = useNoteActions({ notes, query, setNotes, setTotal, fetchFirstPage, toast });
  const labelActions = useNoteLabelActions({ notes, query, setNotes, setTotal, toast });
  const checklistActions = useChecklistActions({ setNotes, toast });
  const reminderActions = useReminderActions({ notes, query, setNotes, setTotal, toast });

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
      ...actions,
      ...labelActions,
      ...checklistActions,
      ...reminderActions,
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
      actions,
      labelActions,
      checklistActions,
      reminderActions,
    ],
  );

  return <NotesContext.Provider value={value}>{children}</NotesContext.Provider>;
}
