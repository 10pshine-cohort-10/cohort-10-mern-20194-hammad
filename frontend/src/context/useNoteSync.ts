import { useCallback, useEffect, useRef } from 'react';
import { useRealtimeEvent } from '../hooks/useRealtimeEvent';
import type { NotesQuery } from '../utils/notesQuery';
import { applyNoteEvent, type NoteEvent } from './noteEvents';
import type { NoteListApi } from './useNoteList';

/** Several events in a row lead to one refresh. */
export const REFRESH_DELAY_MS = 300;

type Deps = Pick<NoteListApi, 'notes' | 'total' | 'setList' | 'isFetching' | 'refresh'> & {
  query: NotesQuery;
};

/** Keeps the list in step with the user's other tabs and devices, for NotesProvider. */
export function useNoteSync({ notes, total, query, setList, isFetching, refresh }: Deps): void {
  const latest = useRef({ notes, total, refresh });
  useEffect(() => {
    latest.current = { notes, total, refresh };
  });

  // Set from the first event until its refresh is done.
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const wanted = useRef(false);
  const refreshSoon = useCallback(function schedule(): void {
    wanted.current = true;
    if (timer.current !== undefined) return;
    const started = setTimeout(() => {
      wanted.current = false;
      void latest.current.refresh().then((done) => {
        // Not if the provider was unmounted meanwhile.
        if (timer.current !== started) return;
        timer.current = undefined;
        // Wanted: another event came while the notes were on their way.
        if (!done || wanted.current) schedule();
      });
    }, REFRESH_DELAY_MS);
    timer.current = started;
  }, []);
  useEffect(
    () => () => {
      clearTimeout(timer.current);
      timer.current = undefined;
    },
    [],
  );

  const apply = (event: NoteEvent): void => {
    const current = { notes: latest.current.notes, total: latest.current.total };
    setList((list) => applyNoteEvent(list, query, event).list);
    if (isFetching() || applyNoteEvent(current, query, event).refresh) refreshSoon();
  };

  useRealtimeEvent('note:created', (payload) => apply({ type: 'note:created', payload }));
  useRealtimeEvent('note:updated', (payload) => apply({ type: 'note:updated', payload }));
  useRealtimeEvent('note:deleted', (payload) => apply({ type: 'note:deleted', payload }));
  useRealtimeEvent('note:restored', (payload) => apply({ type: 'note:restored', payload }));
  useRealtimeEvent('notes:reordered', (payload) => apply({ type: 'notes:reordered', payload }));
  useRealtimeEvent('notes:changed', (payload) => apply({ type: 'notes:changed', payload }));
  useRealtimeEvent('connected', ({ missed }) => {
    if (missed) refreshSoon();
  });
}
