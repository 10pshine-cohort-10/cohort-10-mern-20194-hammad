import type { AttachmentKind, NoteColor, NoteType } from '../models/note.model';

export interface ChecklistItemRecord {
  id: string;
  text: string;
  isChecked: boolean;
  position: number;
}

export interface AttachmentRecord {
  id: string;
  url: string;
  kind: AttachmentKind;
  originalName: string;
  mimeType: string;
  sizeBytes: number;
}

/** A note as the repository returns it and the API sends it: plain data, ids as strings. */
export interface NoteRecord {
  id: string;
  title: string;
  content: string;
  contentText: string;
  type: NoteType;
  checklist: ChecklistItemRecord[];
  color: NoteColor;
  labels: string[];
  isPinned: boolean;
  isArchived: boolean;
  trashedAt: Date | null;
  position: number;
  reminderAt: Date | null;
  reminderSentAt: Date | null;
  attachments: AttachmentRecord[];
  createdAt: Date;
  updatedAt: Date;
}

/** A note as the service returns it: notes in the trash also say when they will be purged. */
export interface NoteView extends NoteRecord {
  /** Trashed notes only: whole days left, rounded up; 0 when the next purge deletes it. */
  daysUntilPurge?: number;
}

/** One page of a list. */
export interface Page<T> {
  items: T[];
  page: number;
  limit: number;
  total: number;
}

/** Counts for the profile screen. Trashed notes only count towards `trashed`. */
export interface NoteStats {
  /** Every note outside the trash, archived ones included. */
  total: number;
  pinned: number;
  archived: number;
  trashed: number;
  /** Different labels in use. */
  labels: number;
  /** Reminders that have not been sent yet. */
  reminders: number;
  checklists: number;
}
