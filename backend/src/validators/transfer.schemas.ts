import { z } from 'zod';
import { MAX_LABELS_PER_USER } from '../models/label.model';
import { MAX_CHECKLIST_ITEMS } from '../utils/checklist';
import { EXPORT_FORMATS, EXPORT_VERSION } from '../types/transfer';
import { labelNameSchema } from './label.schemas';
import {
  colorSchema,
  contentSchema,
  isoDateTimeSchema,
  noteTypeSchema,
  titleSchema,
} from './note.schemas';
import { MAX_CHECKLIST_TEXT_LENGTH } from '../models/note.model';

/** GET /notes/:id/export?format= */
export const exportQuerySchema = z.object({
  format: z.enum(EXPORT_FORMATS, { error: 'Format must be txt, md or json' }),
});

/** The file as a whole. Each note is checked on its own, so one bad note doesn't stop the rest. */
export const importFileSchema = z.object({
  version: z.literal(EXPORT_VERSION),
  notes: z.array(z.unknown()),
});

/**
 * One note of an import file. Everything but its text may be missing. Attachments are ignored:
 * the file has only their addresses.
 */
export const importNoteSchema = z.object({
  title: titleSchema.default(''),
  content: contentSchema.default(''),
  type: noteTypeSchema.default('text'),
  checklist: z
    .array(
      z.object({
        text: z
          .string({ error: 'Item text must be text' })
          .trim()
          .max(
            MAX_CHECKLIST_TEXT_LENGTH,
            `Each item must be at most ${MAX_CHECKLIST_TEXT_LENGTH} characters`,
          ),
        isChecked: z.boolean({ error: 'isChecked must be true or false' }).default(false),
      }),
      { error: 'Checklist must be a list of items' },
    )
    .max(MAX_CHECKLIST_ITEMS, `A checklist can have at most ${MAX_CHECKLIST_ITEMS} items`)
    .default([]),
  color: colorSchema.default('default'),
  labels: z
    .array(labelNameSchema, { error: 'Labels must be a list of names' })
    .max(MAX_LABELS_PER_USER, `A note can have at most ${MAX_LABELS_PER_USER} labels`)
    .default([]),
  isPinned: z.boolean({ error: 'isPinned must be true or false' }).default(false),
  isArchived: z.boolean({ error: 'isArchived must be true or false' }).default(false),
  reminderAt: isoDateTimeSchema.nullable().default(null),
  createdAt: isoDateTimeSchema.optional(),
  updatedAt: isoDateTimeSchema.optional(),
});

export type ExportQuery = z.infer<typeof exportQuerySchema>;
export type ImportNote = z.infer<typeof importNoteSchema>;
