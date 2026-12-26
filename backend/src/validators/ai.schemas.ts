import { z } from 'zod';
import { labelIdsSchema } from './label.schemas';
import { contentSchema, titleSchema } from './note.schemas';

/** A corrected note must come back whole, so a long one can't be shortened to fit: it's refused. */
export const MAX_GRAMMAR_LENGTH = 8000;

/** The note's HTML as it is in the editor, saved or not. A checklist sends its items as lines. */
export const titleBodySchema = z.object({ content: contentSchema });

export const grammarBodySchema = z.object({
  content: contentSchema.max(MAX_GRAMMAR_LENGTH, 'This note is too long for a grammar check'),
});

export const tagsBodySchema = z.object({
  title: titleSchema.default(''),
  content: contentSchema.default(''),
  /** The labels the note has. */
  labelIds: labelIdsSchema.default([]),
});

export type TitleBody = z.infer<typeof titleBodySchema>;
export type GrammarBody = z.infer<typeof grammarBodySchema>;
export type TagsBody = z.infer<typeof tagsBodySchema>;
