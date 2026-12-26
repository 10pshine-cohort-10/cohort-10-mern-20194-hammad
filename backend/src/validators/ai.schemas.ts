import { z } from 'zod';
import { isTimeZone } from '../utils/timeZone';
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

export const MAX_ASSISTANT_MESSAGES = 10;
export const MAX_ASSISTANT_MESSAGE_LENGTH = 2000;

/** The last messages of the conversation, which only the client keeps; the newest is the user's. */
export const assistantBodySchema = z.object({
  messages: z
    .array(
      z.object({
        role: z.enum(['user', 'assistant']),
        content: z
          .string({ error: 'Write a message' })
          .trim()
          .min(1, 'Write a message')
          .max(
            MAX_ASSISTANT_MESSAGE_LENGTH,
            `A message can have at most ${MAX_ASSISTANT_MESSAGE_LENGTH} characters`,
          ),
      }),
    )
    .min(1, 'Write a message')
    .max(MAX_ASSISTANT_MESSAGES, `Send at most ${MAX_ASSISTANT_MESSAGES} messages`)
    .refine((messages) => messages.at(-1)?.role === 'user', {
      error: 'The last message must be from the user',
    }),
  /** For "tomorrow at 8": an IANA name such as Asia/Karachi. */
  timeZone: z.string().max(100).refine(isTimeZone, { error: 'Unknown time zone' }).default('UTC'),
});

export type AssistantBody = z.infer<typeof assistantBodySchema>;
export type TitleBody = z.infer<typeof titleBodySchema>;
export type GrammarBody = z.infer<typeof grammarBodySchema>;
export type TagsBody = z.infer<typeof tagsBodySchema>;
