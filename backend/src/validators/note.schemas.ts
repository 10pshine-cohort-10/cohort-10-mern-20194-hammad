import { z } from 'zod';
import {
  MAX_CONTENT_LENGTH,
  MAX_TITLE_LENGTH,
  NOTE_COLORS,
  NOTE_TYPES,
} from '../models/note.model';
import { NOTE_SORTS, NOTE_VIEWS, SORT_ORDERS } from '../repositories/noteQuery';
import { objectIdSchema, paginationQuerySchema } from './common.schemas';

const titleSchema = z
  .string({ error: 'Title must be text' })
  .trim()
  .max(MAX_TITLE_LENGTH, `Title must be at most ${MAX_TITLE_LENGTH} characters`);

const contentSchema = z
  .string({ error: 'Content must be text' })
  .max(MAX_CONTENT_LENGTH, `Content must be at most ${MAX_CONTENT_LENGTH} characters`);

/** A new note. The service checks that it has a title or some content. */
export const createNoteBodySchema = z.object({
  title: titleSchema.default(''),
  content: contentSchema.default(''),
});

/** A partial update: at least one field. */
export const updateNoteBodySchema = z
  .object({ title: titleSchema.optional(), content: contentSchema.optional() })
  .refine((body) => body.title !== undefined || body.content !== undefined, {
    error: 'Send a title or content to update',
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
  color: z.enum(NOTE_COLORS).optional(),
  type: z.enum(NOTE_TYPES).optional(),
  label: objectIdSchema.optional(),
  sort: z.enum(NOTE_SORTS).optional(),
  order: z.enum(SORT_ORDERS).optional(),
});

export type CreateNoteBody = z.infer<typeof createNoteBodySchema>;
export type UpdateNoteBody = z.infer<typeof updateNoteBodySchema>;
export type PinNoteBody = z.infer<typeof pinNoteBodySchema>;
export type ListNotesQuery = z.infer<typeof listNotesQuerySchema>;
