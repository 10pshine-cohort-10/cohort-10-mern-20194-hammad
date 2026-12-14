import type { AttachmentKind, NoteType } from '../models/note.model';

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
  color: string;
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

/** One page of a list. */
export interface Page<T> {
  items: T[];
  page: number;
  limit: number;
  total: number;
}
