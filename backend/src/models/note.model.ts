import { Schema, model, type Model, type Types } from 'mongoose';

export const NOTE_TYPES = ['text', 'checklist'] as const;
export const ATTACHMENT_KINDS = ['image', 'file'] as const;

/** Palette keys: the frontend maps each to a light and a dark colour. */
export const NOTE_COLORS = [
  'default',
  'red',
  'orange',
  'yellow',
  'green',
  'teal',
  'blue',
  'purple',
  'pink',
  'brown',
  'gray',
] as const;

export type NoteColor = (typeof NOTE_COLORS)[number];
export type NoteType = (typeof NOTE_TYPES)[number];
export type AttachmentKind = (typeof ATTACHMENT_KINDS)[number];

export const MAX_TITLE_LENGTH = 255;
/** Sanitized HTML, so roughly 100k characters of markup. */
export const MAX_CONTENT_LENGTH = 100_000;
export const MAX_CHECKLIST_TEXT_LENGTH = 500;

/** One checklist line (step 19). Embedded: always read with its note, never shared. */
export interface IChecklistItem {
  _id: Types.ObjectId;
  text: string;
  isChecked: boolean;
  position: number;
}

/** An uploaded file (step 26). Embedded for the same reason as checklist items. */
export interface IAttachment {
  _id: Types.ObjectId;
  url: string;
  publicId: string;
  kind: AttachmentKind;
  originalName: string;
  mimeType: string;
  sizeBytes: number;
}

export interface INote {
  user: Types.ObjectId;
  title: string;
  /** Sanitized HTML from the editor (utils/sanitize.ts runs before every save). */
  content: string;
  /** Plain text of content, for search, previews and export. */
  contentText: string;
  type: NoteType;
  checklist: IChecklistItem[];
  /** A palette key, not a raw CSS colour. */
  color: NoteColor;
  /** Referenced, not embedded: labels are shared across notes and can be renamed (step 18). */
  labels: Types.ObjectId[];
  isPinned: boolean;
  isArchived: boolean;
  /** Set when moved to the trash (step 15); null otherwise. */
  trashedAt: Date | null;
  /** Manual order within the dashboard (step 17). */
  position: number;
  reminderAt: Date | null;
  reminderSentAt: Date | null;
  attachments: IAttachment[];
  createdAt: Date;
  updatedAt: Date;
}

/** A note as returned by .lean() or toObject(). */
export type LeanNote = INote & { _id: Types.ObjectId };

export type NoteModel = Model<INote>;

const checklistItemSchema = new Schema<IChecklistItem>({
  text: { type: String, required: true, trim: true, maxlength: MAX_CHECKLIST_TEXT_LENGTH },
  isChecked: { type: Boolean, default: false },
  position: { type: Number, default: 0 },
});

const attachmentSchema = new Schema<IAttachment>({
  url: { type: String, required: true },
  publicId: { type: String, required: true },
  kind: { type: String, enum: ATTACHMENT_KINDS, required: true },
  originalName: { type: String, required: true },
  mimeType: { type: String, required: true },
  sizeBytes: { type: Number, required: true, min: 0 },
});

const noteSchema = new Schema<INote, NoteModel>(
  {
    user: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    title: { type: String, trim: true, maxlength: MAX_TITLE_LENGTH, default: '' },
    content: { type: String, maxlength: MAX_CONTENT_LENGTH, default: '' },
    contentText: { type: String, default: '' },
    type: { type: String, enum: NOTE_TYPES, default: 'text' },
    checklist: { type: [checklistItemSchema], default: [] },
    color: { type: String, enum: NOTE_COLORS, default: 'default' },
    labels: { type: [{ type: Schema.Types.ObjectId, ref: 'Label' }], default: [] },
    isPinned: { type: Boolean, default: false },
    isArchived: { type: Boolean, default: false },
    trashedAt: { type: Date, default: null },
    position: { type: Number, default: 0 },
    reminderAt: { type: Date, default: null },
    reminderSentAt: { type: Date, default: null },
    attachments: { type: [attachmentSchema], default: [] },
  },
  { timestamps: true },
);

// The dashboard query: one user's active/archived/trashed notes, pinned first, in order.
noteSchema.index({ user: 1, isArchived: 1, trashedAt: 1, isPinned: -1, position: 1 });
// The nightly trash purge, which looks across all users (step 15).
noteSchema.index({ trashedAt: 1 });
// A user's reminders (step 20).
noteSchema.index({ user: 1, reminderAt: 1 });
// The reminders job, which looks across all users for due reminders not sent yet.
noteSchema.index({ reminderSentAt: 1, reminderAt: 1 });
// Notes with a label (step 18).
noteSchema.index({ user: 1, labels: 1 });
// Full-text search (step 14); a title match counts five times a body match.
noteSchema.index(
  { title: 'text', contentText: 'text' },
  { weights: { title: 5, contentText: 1 }, name: 'note_text_search' },
);

export const Note = model<INote, NoteModel>('Note', noteSchema);

// Note queries fill in label names (populate), which needs the Label model registered.
import './label.model';
