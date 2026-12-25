import { z } from 'zod';
import { MAX_LABEL_NAME_LENGTH, MAX_LABELS_PER_USER } from '../models/label.model';
import { objectIdSchema } from './common.schemas';

export const labelNameSchema = z
  .string({ error: 'Name must be text' })
  .trim()
  .min(1, 'Give the label a name')
  .max(MAX_LABEL_NAME_LENGTH, `Name must be at most ${MAX_LABEL_NAME_LENGTH} characters`);

/** A new label, or a new name for one. */
export const labelBodySchema = z.object({ name: labelNameSchema });

/** All of a note's labels (an empty list removes them all). A repeated id counts once. */
export const labelIdsSchema = z
  .array(objectIdSchema, { error: 'Send a list of label ids' })
  .max(MAX_LABELS_PER_USER, `A note can have at most ${MAX_LABELS_PER_USER} labels`)
  .transform((ids) => [...new Set(ids)]);

export const setNoteLabelsBodySchema = z.object({ labelIds: labelIdsSchema });

export type LabelBody = z.infer<typeof labelBodySchema>;
export type SetNoteLabelsBody = z.infer<typeof setNoteLabelsBodySchema>;
