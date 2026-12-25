import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type Dispatch,
  type SetStateAction,
} from 'react';
import { writes } from '../api/client';
import { notesApi } from '../api/notes.api';
import type { Note } from '../types/models';
import type { NotesQuery } from '../utils/notesQuery';
import type { NoteList } from './noteEvents';
import { errorMessage } from './noteMoves';
import type { ToastApi } from './ToastContext';

export type NotesStatus = 'loading' | 'ready' | 'error';

export interface NoteListApi extends NoteList {
  status: NotesStatus;
  error: string | null;
  loadingMore: boolean;
  /** The query that the notes are the answer to. */
  loadedQuery: NotesQuery;
  setList: Dispatch<SetStateAction<NoteList>>;
  setNotes: Dispatch<SetStateAction<Note[]>>;
  setTotal: Dispatch<SetStateAction<number>>;
  fetchFirstPage: () => void;
  reload: () => void;
  loadMore: () => Promise<void>;
  /** True while the list is being fetched: the answer may miss a change made just now. */
  isFetching: () => boolean;
  /**
   * Fetches the loaded pages again without showing it; a failure keeps the list. Resolves to
   * false if it couldn't be done now (a load or a change is under way) and is still needed.
   */
  refresh: () => Promise<boolean>;
}

const resolve = <T>(action: SetStateAction<T>, current: T): T =>
  typeof action === 'function' ? (action as (value: T) => T)(current) : action;

/** Adds notes that aren't in the list yet (a note can move between pages meanwhile). */
function merge(notes: Note[], more: Note[]): Note[] {
  const known = new Set(notes.map((note) => note.id));
  return [...notes, ...more.filter((note) => !known.has(note.id))];
}

/** Loads the notes of a query, page by page, for NotesProvider. */
export function useNoteList(query: NotesQuery, toast: ToastApi): NoteListApi {
  const [list, setList] = useState<NoteList>({ notes: [], total: 0 });
  const [page, setPage] = useState(1);
  const [status, setStatus] = useState<NotesStatus>('loading');
  const [error, setError] = useState<string | null>(null);
  const [loadingMore, setLoadingMore] = useState(false);
  const [loadedQuery, setLoadedQuery] = useState(query);
  // Ignores answers to requests that a newer load has replaced.
  const requestId = useRef(0);
  const fetching = useRef(0);
  const timesMore = useRef(0);

  const setNotes = useCallback<NoteListApi['setNotes']>(
    (action) => setList((current) => ({ ...current, notes: resolve(action, current.notes) })),
    [],
  );
  const setTotal = useCallback<NoteListApi['setTotal']>(
    (action) => setList((current) => ({ ...current, total: resolve(action, current.total) })),
    [],
  );
  const isFetching = useCallback(() => fetching.current > 0, []);

  /** Loads the first page. Only sets state when the answer arrives. */
  const fetchFirstPage = useCallback(() => {
    const id = ++requestId.current;
    fetching.current++;
    notesApi
      .list(1, query)
      .then((result) => {
        if (id !== requestId.current) return;
        setList({ notes: result.items, total: result.total });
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
      })
      .finally(() => {
        fetching.current--;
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

  const refresh = useCallback(async () => {
    if (fetching.current > 0 || writes.busy()) return false;
    const id = ++requestId.current;
    const writesBefore = writes.count();
    const moreBefore = timesMore.current;
    fetching.current++;
    try {
      const pages = await Promise.all(
        Array.from({ length: page }, (_, index) => notesApi.list(index + 1, query)),
      );
      // Another load, another page, or a change made here that the answer may not have.
      if (
        id !== requestId.current ||
        timesMore.current !== moreBefore ||
        writes.count() !== writesBefore
      ) {
        return false;
      }
      setList({
        notes: pages.reduce<Note[]>((notes, { items }) => merge(notes, items), []),
        total: pages[0]?.total ?? 0,
      });
      setError(null);
      setStatus('ready');
    } catch {
      // Offline: the list is refreshed again on reconnecting.
    } finally {
      fetching.current--;
    }
    return true;
  }, [page, query]);

  const loadMore = useCallback(async () => {
    const id = requestId.current;
    timesMore.current++;
    fetching.current++;
    setLoadingMore(true);
    try {
      const result = await notesApi.list(page + 1, query);
      // The query changed meanwhile: these notes belong to the old list.
      if (id !== requestId.current) return;
      setList(({ notes }) => ({ notes: merge(notes, result.items), total: result.total }));
      setPage(result.page);
    } catch (err) {
      toast.error(`Could not load more notes. ${errorMessage(err)}`);
    } finally {
      fetching.current--;
      setLoadingMore(false);
    }
  }, [page, query, toast]);

  return {
    ...list,
    status,
    error,
    loadingMore,
    loadedQuery,
    setList,
    setNotes,
    setTotal,
    fetchFirstPage,
    reload,
    loadMore,
    isFetching,
    refresh,
  };
}
