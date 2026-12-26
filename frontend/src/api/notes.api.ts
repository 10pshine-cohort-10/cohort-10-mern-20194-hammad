import type {
  ChecklistItemInput,
  DueReminders,
  ExportFormat,
  ImportResult,
  Note,
  NoteColor,
  NoteType,
  Page,
} from '../types/models';
import type { DownloadedFile } from '../utils/download';
import type { NotesQuery } from '../utils/notesQuery';
import { api } from './client';

export interface NoteInput {
  title?: string;
  /** HTML; the server sanitizes it. Text notes only. */
  content?: string;
  /** Changing it converts the note unless its new content or checklist comes with it. */
  type?: NoteType;
  /** Checklist notes only: every item, in order. Blank items are dropped. */
  checklist?: ChecklistItemInput[];
  /** Changing only the colour doesn't count as an edit. */
  color?: NoteColor;
  /** New notes only: the labels to start with. */
  labelIds?: string[];
}

/** A note's place in the manual order. */
export interface NotePosition {
  id: string;
  position: number;
}

interface NotePayload {
  note: Note;
}

/** The most notes the API returns per page. */
export const NOTES_PAGE_LIMIT = 100;

/** 10 MB takes a while on a slow connection. */
const ATTACHMENT_TIMEOUT_MS = 180_000;

const noteUrl = (id: string): string => `/notes/${encodeURIComponent(id)}`;

export const notesApi = {
  list: (page = 1, query: NotesQuery = {}, limit = NOTES_PAGE_LIMIT): Promise<Page<Note>> =>
    api.get<Page<Note>>('/notes', { params: { ...query, page, limit } }),

  get: async (id: string): Promise<Note> => (await api.get<NotePayload>(noteUrl(id))).note,

  create: async (input: NoteInput): Promise<Note> =>
    (await api.post<NotePayload>('/notes', input)).note,

  update: async (id: string, input: NoteInput): Promise<Note> =>
    (await api.patch<NotePayload>(noteUrl(id), input)).note,

  /** A new note with the same content, colour and type, first in the list. */
  copy: async (id: string): Promise<Note> =>
    (await api.post<NotePayload>(`${noteUrl(id)}/copy`)).note,

  /** Saves a new manual order. */
  reorder: async (items: NotePosition[]): Promise<void> => {
    await api.patch<null>('/notes/reorder', items);
  },

  /** Replaces the note's labels (an empty list removes them). Not an edit. */
  setLabels: async (id: string, labelIds: string[]): Promise<Note> =>
    (await api.put<NotePayload>(`${noteUrl(id)}/labels`, { labelIds })).note,

  /** Ticks or unticks one item of a checklist note. */
  setChecklistItem: async (id: string, itemId: string, isChecked: boolean): Promise<Note> =>
    (
      await api.patch<NotePayload>(`${noteUrl(id)}/checklist/${encodeURIComponent(itemId)}`, {
        isChecked,
      })
    ).note,

  /** Sets a reminder (an ISO time in the future). Not an edit. */
  setReminder: async (id: string, reminderAt: string): Promise<Note> =>
    (await api.put<NotePayload>(`${noteUrl(id)}/reminder`, { reminderAt })).note,

  clearReminder: async (id: string): Promise<Note> =>
    (await api.delete<NotePayload>(`${noteUrl(id)}/reminder`)).note,

  /** Reminders that fell due since the last check (its checkedAt); none on the first one. */
  dueReminders: (since?: string): Promise<DueReminders> =>
    api.get<DueReminders>('/notes/reminders/due', { params: since ? { since } : {} }),

  /** One note as a file. The JSON one can be imported again. */
  exportNote: (id: string, format: ExportFormat): Promise<DownloadedFile> =>
    api.download(`${noteUrl(id)}/export`, { params: { format } }),

  /** Every note outside the trash, as a JSON file. */
  exportAll: (): Promise<DownloadedFile> => api.download('/notes/export'),

  /** Adds the notes of a JSON export to the user's own. */
  importNotes: (file: File): Promise<ImportResult> =>
    api.upload<ImportResult>('/notes/import', file),

  /** Attaches a picture or document. `onProgress` gets the part sent, 0 to 1. */
  addAttachment: async (
    id: string,
    file: File,
    onProgress?: (sent: number) => void,
  ): Promise<Note> =>
    (
      await api.upload<NotePayload>(`${noteUrl(id)}/attachments`, file, {
        timeout: ATTACHMENT_TIMEOUT_MS,
        onUploadProgress: ({ progress }) => onProgress?.(progress ?? 0),
      })
    ).note,

  /** Deletes the attachment and its file for good. */
  removeAttachment: async (id: string, attachmentId: string): Promise<Note> =>
    (
      await api.delete<NotePayload>(
        `${noteUrl(id)}/attachments/${encodeURIComponent(attachmentId)}`,
      )
    ).note,

  /** Moves the note to the trash. */
  remove: async (id: string): Promise<void> => {
    await api.delete<null>(noteUrl(id));
  },

  setPinned: async (id: string, isPinned: boolean): Promise<Note> =>
    (await api.patch<NotePayload>(`${noteUrl(id)}/pin`, { isPinned })).note,

  archive: async (id: string): Promise<Note> =>
    (await api.patch<NotePayload>(`${noteUrl(id)}/archive`)).note,

  unarchive: async (id: string): Promise<Note> =>
    (await api.patch<NotePayload>(`${noteUrl(id)}/unarchive`)).note,

  /** Takes the note out of the trash. */
  restore: async (id: string): Promise<Note> =>
    (await api.patch<NotePayload>(`${noteUrl(id)}/restore`)).note,

  /** Deletes a note in the trash for good. */
  deleteForever: async (id: string): Promise<void> => {
    await api.delete<null>(`${noteUrl(id)}/permanent`);
  },

  /** Deletes everything in the trash for good; returns how many notes. */
  emptyTrash: async (): Promise<number> =>
    (await api.delete<{ deletedCount: number }>('/notes/trash')).deletedCount,
};
