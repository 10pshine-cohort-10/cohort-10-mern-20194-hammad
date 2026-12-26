import type { NoteColor, NoteType } from '../models/note.model';

/** The version of the export file's layout. Raise it when the layout changes. */
export const EXPORT_VERSION = 1;

export const EXPORT_FORMATS = ['txt', 'md', 'json'] as const;
export type ExportFormat = (typeof EXPORT_FORMATS)[number];

/** A note in an export file: no ids, which mean nothing in another account. */
export interface ExportedNote {
  title: string;
  type: NoteType;
  /** Sanitized HTML; empty for a checklist. */
  content: string;
  checklist: { text: string; isChecked: boolean }[];
  color: NoteColor;
  /** Label names. */
  labels: string[];
  isPinned: boolean;
  isArchived: boolean;
  reminderAt: Date | null;
  /** Where the files are; the files themselves are not in the export. */
  attachments: { name: string; url: string }[];
  createdAt: Date;
  updatedAt: Date;
}

/** The JSON export, of one note or of all of them. POST /notes/import reads it back. */
export interface ExportFile {
  version: typeof EXPORT_VERSION;
  exportedAt: Date;
  notes: ExportedNote[];
}

/** A file to download. */
export interface Download {
  filename: string;
  body: string;
}

/** Why something in an import file was left out. */
export interface ImportProblem {
  /** The note's place in the file, from 1; null when it isn't about one note. */
  note: number | null;
  message: string;
}

export interface ImportResult {
  imported: number;
  skipped: number;
  errors: ImportProblem[];
}
