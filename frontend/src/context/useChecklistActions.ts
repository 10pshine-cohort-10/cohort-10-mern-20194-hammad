import { useCallback, useMemo, useRef, type Dispatch, type SetStateAction } from 'react';
import { notesApi } from '../api/notes.api';
import type { Note } from '../types/models';
import { errorMessage } from './noteMoves';
import type { ToastApi } from './ToastContext';

export interface ChecklistActionsApi {
  /**
   * Ticks or unticks one item at once and saves it; unticks it again if the server refuses.
   * Resolves to the saved note, or null if it failed.
   */
  setChecklistItem: (id: string, itemId: string, isChecked: boolean) => Promise<Note | null>;
}

type Deps = {
  setNotes: Dispatch<SetStateAction<Note[]>>;
  toast: ToastApi;
};

/** Ticking checklist items from the cards, for NotesProvider. */
export function useChecklistActions({ setNotes, toast }: Deps): ChecklistActionsApi {
  // The newest request per note: an older answer must not undo a newer tick.
  const latest = useRef(new Map<string, number>());

  const setChecklistItem = useCallback(
    async (id: string, itemId: string, isChecked: boolean) => {
      const request = (latest.current.get(id) ?? 0) + 1;
      latest.current.set(id, request);
      // Only this item changes, so quick ticks of other items are never undone.
      const tick = (checked: boolean): void =>
        setNotes((current) =>
          current.map((note) =>
            note.id === id
              ? {
                  ...note,
                  checklist: note.checklist.map((item) =>
                    item.id === itemId ? { ...item, isChecked: checked } : item,
                  ),
                }
              : note,
          ),
        );

      tick(isChecked);
      try {
        const saved = await notesApi.setChecklistItem(id, itemId, isChecked);
        if (latest.current.get(id) === request) {
          setNotes((current) => current.map((note) => (note.id === id ? saved : note)));
        }
        return saved;
      } catch (err) {
        tick(!isChecked);
        toast.error(`Could not update the item. ${errorMessage(err)}`);
        return null;
      }
    },
    [setNotes, toast],
  );

  return useMemo(() => ({ setChecklistItem }), [setChecklistItem]);
}
