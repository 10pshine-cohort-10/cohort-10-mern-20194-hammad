import type { Note, Page } from '../types/models';
import type { NotesQuery } from '../utils/notesQuery';
import { api } from './client';

export interface NoteInput {
  title?: string;
  /** HTML; the server sanitizes it. */
  content?: string;
}

interface NotePayload {
  note: Note;
}

/** The most notes the API returns per page. */
export const NOTES_PAGE_LIMIT = 100;

export const notesApi = {
  list: (page = 1, query: NotesQuery = {}, limit = NOTES_PAGE_LIMIT): Promise<Page<Note>> =>
    api.get<Page<Note>>('/notes', { params: { ...query, page, limit } }),

  get: async (id: string): Promise<Note> =>
    (await api.get<NotePayload>(`/notes/${encodeURIComponent(id)}`)).note,

  create: async (input: NoteInput): Promise<Note> =>
    (await api.post<NotePayload>('/notes', input)).note,

  update: async (id: string, input: NoteInput): Promise<Note> =>
    (await api.patch<NotePayload>(`/notes/${encodeURIComponent(id)}`, input)).note,

  remove: async (id: string): Promise<void> => {
    await api.delete<null>(`/notes/${encodeURIComponent(id)}`);
  },
};
