import { useCallback, useEffect, useMemo, useRef, type Dispatch, type SetStateAction } from 'react';
import { notesApi } from '../api/notes.api';
import type { Note } from '../types/models';
import type { NotesQuery } from '../utils/notesQuery';
import { formatReminder, sortByReminder } from '../utils/reminders';
import { errorMessage } from './noteMoves';
import type { ToastApi } from './ToastContext';

export interface ReminderActionsApi {
  /**
   * Sets a note's reminder (null removes it) at once and reverts on failure. On the Reminders
   * page the note moves to its new place, or leaves the list. Resolves to the saved note, or
   * null if it failed.
   */
  setReminder: (id: string, when: Date | null) => Promise<Note | null>;
}

type Deps = {
  notes: Note[];
  query: NotesQuery;
  setNotes: Dispatch<SetStateAction<Note[]>>;
  setTotal: Dispatch<SetStateAction<number>>;
  toast: ToastApi;
};

/** The reminder actions on notes, for NotesProvider. */
export function useReminderActions({
  notes,
  query,
  setNotes,
  setTotal,
  toast,
}: Deps): ReminderActionsApi {
  const notesRef = useRef(notes);
  const queryRef = useRef(query);
  useEffect(() => {
    notesRef.current = notes;
    queryRef.current = query;
  }, [notes, query]);
  // The newest request per note: an older answer must not undo a newer change.
  const latest = useRef(new Map<string, number>());

  const setReminder = useCallback(
    async (id: string, when: Date | null) => {
      const request = (latest.current.get(id) ?? 0) + 1;
      latest.current.set(id, request);
      const forQuery = queryRef.current;
      // Undefined for a note opened by link that isn't among the loaded ones.
      const before = notesRef.current.find((note) => note.id === id);
      const onPage = forQuery.view === 'reminders';
      const leaves = onPage && when === null;
      const current = (): boolean =>
        queryRef.current === forQuery && latest.current.get(id) === request;

      const place = (list: Note[]): Note[] =>
        onPage && !forQuery.sort && !forQuery.q ? sortByReminder(list) : list;
      const show = (note: Note): void =>
        setNotes((list) => place(list.map((item) => (item.id === id ? note : item))));

      if (before && leaves) {
        setNotes((list) => list.filter((note) => note.id !== id));
        setTotal((count) => Math.max(0, count - 1));
      } else if (before) {
        show({ ...before, reminderAt: when?.toISOString() ?? null, reminderSentAt: null });
      }

      try {
        const saved = when
          ? await notesApi.setReminder(id, when.toISOString())
          : await notesApi.clearReminder(id);
        if (before && !leaves && current()) show(saved);
        toast.success(when ? `Reminder set: ${formatReminder(when)}` : 'Reminder removed');
        return saved;
      } catch (err) {
        if (before && current()) {
          if (leaves) {
            setNotes((list) =>
              list.some((note) => note.id === id) ? list : place([...list, before]),
            );
            setTotal((count) => count + 1);
          } else {
            show(before);
          }
        }
        toast.error(`Could not ${when ? 'set' : 'remove'} the reminder. ${errorMessage(err)}`);
        return null;
      }
    },
    [setNotes, setTotal, toast],
  );

  return useMemo(() => ({ setReminder }), [setReminder]);
}
