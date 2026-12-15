import { z } from 'zod';
import { MAX_CONTENT_LENGTH, MAX_TITLE_LENGTH } from '../models/note.model';
import { paginationQuerySchema } from './common.schemas';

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

export const listNotesQuerySchema = paginationQuerySchema;

export type CreateNoteBody = z.infer<typeof createNoteBodySchema>;
export type UpdateNoteBody = z.infer<typeof updateNoteBodySchema>;
export type ListNotesQuery = z.infer<typeof listNotesQuerySchema>;
