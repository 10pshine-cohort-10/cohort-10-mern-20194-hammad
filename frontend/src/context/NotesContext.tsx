import { createContext, useCallback, useMemo, type ReactElement, type ReactNode } from 'react';
import { notesApi, type NoteInput } from '../api/notes.api';
import { useToast } from '../hooks/useToast';
import type { Note } from '../types/models';
import type { NotesQuery } from '../utils/notesQuery';
import { useAttachmentActions, type AttachmentActionsApi } from './useAttachmentActions';
import { useChecklistActions, type ChecklistActionsApi } from './useChecklistActions';
import { useNoteActions, type NoteActionsApi } from './useNoteActions';
import { useNoteLabelActions, type NoteLabelActionsApi } from './useNoteLabelActions';
import { useNoteList, type NotesStatus } from './useNoteList';
import { useNoteSync } from './useNoteSync';
import { useReminderActions, type ReminderActionsApi } from './useReminderActions';

export interface NotesContextValue
  extends
    NoteActionsApi,
    NoteLabelActionsApi,
    ChecklistActionsApi,
    ReminderActionsApi,
    AttachmentActionsApi {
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
  const {
    notes,
    total,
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
  } = useNoteList(query, toast);
  useNoteSync({ notes, total, query, setList, isFetching, refresh });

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
    [query, fetchFirstPage, setNotes, setTotal],
  );

  const updateNote = useCallback(
    async (id: string, input: NoteInput) => {
      const note = await notesApi.update(id, input);
      setNotes((current) => current.map((existing) => (existing.id === id ? note : existing)));
      return note;
    },
    [setNotes],
  );

  const actions = useNoteActions({ notes, query, setNotes, setTotal, fetchFirstPage, toast });
  const labelActions = useNoteLabelActions({ notes, query, setNotes, setTotal, toast });
  const checklistActions = useChecklistActions({ setNotes, toast });
  const reminderActions = useReminderActions({ notes, query, setNotes, setTotal, toast });
  const attachmentActions = useAttachmentActions({ setNotes, toast });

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
      ...attachmentActions,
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
      attachmentActions,
    ],
  );

  return <NotesContext.Provider value={value}>{children}</NotesContext.Provider>;
}
