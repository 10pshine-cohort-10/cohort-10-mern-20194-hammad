// Shapes shared with the backend API (see backend/src/types). Keep them in step.

/** Every successful API response: { success: true, data }. */
export interface ApiSuccess<T> {
  success: true;
  data: T;
}

export interface ApiErrorDetail {
  field?: string;
  location?: 'body' | 'query' | 'params';
  message: string;
}

/** Every failed API response body: { success: false, error, requestId }. */
export interface ApiErrorBody {
  success: false;
  error: { code: string; message: string; details: ApiErrorDetail[] };
  requestId?: string;
}

/** An API failure as the app sees it, whether the server answered or not. */
export interface ApiError {
  /** The server's error code, or NETWORK_ERROR / TIMEOUT / UNKNOWN_ERROR. */
  code: string;
  message: string;
  details: ApiErrorDetail[];
  /** HTTP status; 0 when no response arrived. */
  status: number;
  requestId?: string;
}

export type Theme = 'light' | 'dark' | 'system';
export type ViewMode = 'grid' | 'list';

/** How the user likes the app to look. */
export interface Preferences {
  theme: Theme;
  viewMode: ViewMode;
}

export interface User {
  id: string;
  name: string;
  email: string;
  avatarUrl: string | null;
  preferences: Preferences;
  isVerified: boolean;
  createdAt: string;
  updatedAt: string;
}

export type NoteColor =
  | 'default'
  | 'red'
  | 'orange'
  | 'yellow'
  | 'green'
  | 'teal'
  | 'blue'
  | 'purple'
  | 'pink'
  | 'brown'
  | 'gray';

export type NoteType = 'text' | 'checklist';

export interface ChecklistItem {
  id: string;
  text: string;
  isChecked: boolean;
  position: number;
}

/** A checklist item as sent to the API: no id for a new item, order given by the list. */
export interface ChecklistItemInput {
  id?: string;
  text: string;
  isChecked: boolean;
}

export interface Attachment {
  id: string;
  url: string;
  kind: 'image' | 'file';
  originalName: string;
  mimeType: string;
  sizeBytes: number;
}

/** A label (backend/src/types/label.ts): on its own, and inside a note. */
export interface Label {
  id: string;
  name: string;
}

/** A note as the API sends it (backend/src/types/note.ts). Dates are ISO strings. */
export interface Note {
  id: string;
  title: string;
  /** Sanitized HTML. Render it only through utils/sanitizeHtml.ts. */
  content: string;
  contentText: string;
  type: NoteType;
  checklist: ChecklistItem[];
  /** A palette key; styles/variables.css maps it to a light and a dark colour. */
  color: NoteColor;
  /** Sorted by name. */
  labels: Label[];
  isPinned: boolean;
  isArchived: boolean;
  trashedAt: string | null;
  position: number;
  reminderAt: string | null;
  reminderSentAt: string | null;
  attachments: Attachment[];
  createdAt: string;
  updatedAt: string;
  /** Notes in the trash only: whole days until it is deleted for good. */
  daysUntilPurge?: number;
}

/** GET /notes/reminders/due (backend/src/types/note.ts). */
export interface DueReminders {
  notes: Note[];
  /** The server's time of this check: send it as `since` next time. */
  checkedAt: string;
}

export type ExportFormat = 'txt' | 'md' | 'json';

/** POST /notes/import (backend/src/types/transfer.ts). */
export interface ImportResult {
  imported: number;
  skipped: number;
  errors: {
    /** The note's place in the file, from 1; null when it isn't about one note. */
    note: number | null;
    message: string;
  }[];
}

/** Counts for the profile screen. Trashed notes only count towards `trashed`. */
export interface NoteStats {
  total: number;
  pinned: number;
  archived: number;
  trashed: number;
  labels: number;
  reminders: number;
  checklists: number;
}

/** One page of a list: { items, page, limit, total }. */
export interface Page<T> {
  items: T[];
  page: number;
  limit: number;
  total: number;
}
