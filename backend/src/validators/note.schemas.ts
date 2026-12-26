import { z } from 'zod';
import {
  MAX_CHECKLIST_TEXT_LENGTH,
  MAX_CONTENT_LENGTH,
  MAX_TITLE_LENGTH,
  NOTE_COLORS,
  NOTE_TYPES,
} from '../models/note.model';
import { NOTE_SORTS, NOTE_VIEWS, SORT_ORDERS } from '../repositories/noteQuery';
import { MAX_CHECKLIST_ITEMS } from '../utils/checklist';
import { idParamsSchema, objectIdSchema, paginationQuerySchema } from './common.schemas';
import { labelIdsSchema } from './label.schemas';

export const titleSchema = z
  .string({ error: 'Title must be text' })
  .trim()
  .max(MAX_TITLE_LENGTH, `Title must be at most ${MAX_TITLE_LENGTH} characters`);

export const contentSchema = z
  .string({ error: 'Content must be text' })
  .max(MAX_CONTENT_LENGTH, `Content must be at most ${MAX_CONTENT_LENGTH} characters`);

export const noteTypeSchema = z.enum(NOTE_TYPES, { error: 'Type must be text or checklist' });

/** One checklist line. A new item has no id; blank items are dropped when the note is saved. */
const checklistItemSchema = z.object({
  id: objectIdSchema.optional(),
  text: z
    .string({ error: 'Item text must be text' })
    .trim()
    .max(
      MAX_CHECKLIST_TEXT_LENGTH,
      `Each item must be at most ${MAX_CHECKLIST_TEXT_LENGTH} characters`,
    ),
  isChecked: z.boolean({ error: 'isChecked must be true or false' }).default(false),
});

/** A checklist's items in display order (the server numbers their positions). */
export const checklistSchema = z
  .array(checklistItemSchema, { error: 'Checklist must be a list of items' })
  .max(MAX_CHECKLIST_ITEMS, `A checklist can have at most ${MAX_CHECKLIST_ITEMS} items`)
  .refine(
    (items) => {
      const ids = items.flatMap((item) => (item.id ? [item.id] : []));
      return new Set(ids).size === ids.length;
    },
    { error: 'Each item may appear only once' },
  );

/**
 * A new note. A text note uses content, a checklist note uses checklist (the other is
 * ignored). The service checks that it has a title or something in it, and its labels.
 */
export const createNoteBodySchema = z.object({
  title: titleSchema.default(''),
  content: contentSchema.default(''),
  type: noteTypeSchema.default('text'),
  checklist: checklistSchema.default([]),
  labelIds: labelIdsSchema.default([]),
});

export const colorSchema = z.enum(NOTE_COLORS, { error: 'Choose one of the palette colours' });

/**
 * A partial update: at least one field. Changing the type converts the note (text lines become
 * items and back) unless the new content or checklist is sent with it.
 */
export const updateNoteBodySchema = z
  .object({
    title: titleSchema.optional(),
    content: contentSchema.optional(),
    color: colorSchema.optional(),
    type: noteTypeSchema.optional(),
    checklist: checklistSchema.optional(),
  })
  .refine((body) => Object.values(body).some((value) => value !== undefined), {
    error: 'Send a title, content, colour, type or checklist to update',
  });

/** An ISO date and time with a time zone ("2027-01-05T08:00:00+05:00"), as a Date. */
export const isoDateTimeSchema = z.iso
  .datetime({
    offset: true,
    error: 'Give a date and time with a time zone, such as 2027-01-05T08:00:00Z',
  })
  .transform((value) => new Date(value));

/** PUT /notes/:id/reminder. The service checks that the time is in the future. */
export const reminderBodySchema = z.object({ reminderAt: isoDateTimeSchema });

/** GET /notes/reminders/due?since=: the `checkedAt` of the last check; none the first time. */
export const dueRemindersQuerySchema = z.object({ since: isoDateTimeSchema.optional() });

/** /notes/:id/checklist/:itemId */
export const checklistItemParamsSchema = idParamsSchema.extend({ itemId: objectIdSchema });

/** /notes/:id/attachments/:attId */
export const attachmentParamsSchema = idParamsSchema.extend({ attId: objectIdSchema });

/** The wanted state rather than a toggle, so a repeated request does no harm. */
export const checklistItemStateBodySchema = z.object({
  isChecked: z.boolean({ error: 'isChecked must be true or false' }),
});

export const MAX_REORDER_ITEMS = 500;
/** Positions stay well inside the range a double holds exactly. */
const MAX_POSITION = 1_000_000_000;

/** [{ id, position }, ...]: the new manual order of some of the user's notes. */
export const reorderNotesBodySchema = z
  .array(
    z.object({
      id: objectIdSchema,
      position: z.number().int().min(-MAX_POSITION).max(MAX_POSITION),
    }),
  )
  .min(1, 'Send at least one note')
  .max(MAX_REORDER_ITEMS, `Send at most ${MAX_REORDER_ITEMS} notes at once`)
  .refine((items) => new Set(items.map((item) => item.id)).size === items.length, {
    error: 'Each note may appear only once',
  });

/** The wanted state rather than a toggle, so a repeated request does no harm. */
export const pinNoteBodySchema = z.object({
  isPinned: z.boolean({ error: 'isPinned must be true or false' }),
});

export const MAX_SEARCH_LENGTH = 100;

export const listNotesQuerySchema = paginationQuerySchema.extend({
  view: z.enum(NOTE_VIEWS).default('active'),
  /** Search text. Blank means no search. */
  q: z
    .string({ error: 'Search must be text' })
    .trim()
    .max(MAX_SEARCH_LENGTH, `Search must be at most ${MAX_SEARCH_LENGTH} characters`)
    .transform((value) => value || undefined)
    .optional(),
  color: colorSchema.optional(),
  type: z.enum(NOTE_TYPES).optional(),
  label: objectIdSchema.optional(),
  sort: z.enum(NOTE_SORTS).optional(),
  order: z.enum(SORT_ORDERS).optional(),
});

export type CreateNoteBody = z.infer<typeof createNoteBodySchema>;
export type UpdateNoteBody = z.infer<typeof updateNoteBodySchema>;
export type ReorderNotesBody = z.infer<typeof reorderNotesBodySchema>;
export type PinNoteBody = z.infer<typeof pinNoteBodySchema>;
export type ReminderBody = z.infer<typeof reminderBodySchema>;
export type DueRemindersQuery = z.infer<typeof dueRemindersQuerySchema>;
export type AttachmentParams = z.infer<typeof attachmentParamsSchema>;
export type ChecklistItemParams = z.infer<typeof checklistItemParamsSchema>;
export type ChecklistItemStateBody = z.infer<typeof checklistItemStateBodySchema>;
export type ListNotesQuery = z.infer<typeof listNotesQuerySchema>;
