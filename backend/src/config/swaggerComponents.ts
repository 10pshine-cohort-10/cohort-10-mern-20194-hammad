import { z } from 'zod';
import { ATTACHMENT_KINDS, NOTE_COLORS, NOTE_TYPES } from '../models/note.model';
import { THEMES, VIEW_MODES } from '../models/user.model';
import {
  assistantBodySchema,
  grammarBodySchema,
  tagsBodySchema,
  titleBodySchema,
} from '../validators/ai.schemas';
import {
  forgotPasswordBodySchema,
  loginBodySchema,
  registerBodySchema,
  resetPasswordBodySchema,
  verifyEmailQuerySchema,
} from '../validators/auth.schemas';
import { labelBodySchema, setNoteLabelsBodySchema } from '../validators/label.schemas';
import {
  attachmentParamsSchema,
  checklistItemParamsSchema,
  checklistItemStateBodySchema,
  createNoteBodySchema,
  dueRemindersQuerySchema,
  listNotesQuerySchema,
  pinNoteBodySchema,
  reminderBodySchema,
  reorderNotesBodySchema,
  updateNoteBodySchema,
} from '../validators/note.schemas';
import { exportQuerySchema } from '../validators/transfer.schemas';
import {
  changePasswordBodySchema,
  deleteAccountBodySchema,
  updatePreferencesBodySchema,
  updateProfileBodySchema,
} from '../validators/user.schemas';

type Schema = Record<string, unknown>;

/** What a client may send, straight from the zod schema that checks it. */
function requestSchema(schema: z.ZodType): Schema {
  return z.toJSONSchema(schema, {
    target: 'openapi-3.0',
    io: 'input',
    override: ({ jsonSchema }) => {
      // zod's pattern for dates is unreadable, and the format says the same.
      if (jsonSchema.format === 'date-time') delete jsonSchema.pattern;
    },
  });
}

/** One reusable parameter for each field of a query or params schema. */
function parameters<T extends z.ZodRawShape>(
  place: 'query' | 'path',
  schema: z.ZodObject<T>,
  descriptions: Record<keyof T & string, string>,
): Record<string, Schema> {
  const { properties, required = [] } = requestSchema(schema) as {
    properties: Record<string, Schema>;
    required?: string[];
  };
  return Object.fromEntries(
    Object.entries(descriptions).map(([name, description]) => [
      name,
      { in: place, name, description, required: required.includes(name), schema: properties[name] },
    ]),
  );
}

const ref = (name: string): Schema => ({ $ref: `#/components/schemas/${name}` });
const list = (items: Schema): Schema => ({ type: 'array', items });
const text: Schema = { type: 'string' };
const count: Schema = { type: 'integer', minimum: 0 };
const flag: Schema = { type: 'boolean' };
const id: Schema = { type: 'string', example: '665f1c2ab7e4d90012ab34cd' };
const time: Schema = { type: 'string', format: 'date-time' };
const orNull = (schema: Schema): Schema => ({ ...schema, nullable: true });
const oneOf = (values: readonly string[]): Schema => ({ type: 'string', enum: values });

/** An object with exactly these fields; all are always there except the optional ones. */
function object(properties: Record<string, Schema>, optional: string[] = []): Schema {
  return {
    type: 'object',
    properties,
    required: Object.keys(properties).filter((name) => !optional.includes(name)),
    additionalProperties: false,
  };
}

const json = (schema: Schema): Schema => ({ 'application/json': { schema } });

/** A successful answer: { success: true, data }. */
const answer = (description: string, data: Schema): Schema => ({
  description,
  content: json(object({ success: { type: 'boolean', enum: [true] }, data })),
});

const NOTHING: Schema = { type: 'object', nullable: true, example: null };

const failure = (description: string): Schema => ({
  description,
  content: json(ref('Error')),
});

const VALIDATION = '`VALIDATION_ERROR`: a field, parameter or id is not valid; see `details`.';

/** What the API sends. The types in src/types say the same; a test compares real answers. */
const schemas = {
  Error: object(
    {
      success: { type: 'boolean', enum: [false] },
      error: object(
        {
          code: { ...text, example: 'VALIDATION_ERROR' },
          message: { ...text, example: 'Request validation failed' },
          details: list(
            object({ field: text, location: oneOf(['body', 'query', 'params']), message: text }, [
              'field',
              'location',
            ]),
          ),
          stack: { ...text, description: 'Only outside production, for server errors' },
        },
        ['stack'],
      ),
      requestId: { ...text, description: 'Also in the server log and the X-Request-Id header' },
    },
    ['requestId'],
  ),
  User: object({
    id,
    name: { ...text, example: 'Ada Lovelace' },
    email: { ...text, example: 'ada@example.com' },
    avatarUrl: orNull(text),
    preferences: object({ theme: oneOf(THEMES), viewMode: oneOf(VIEW_MODES) }),
    isVerified: { ...flag, description: 'Whether the email address is confirmed' },
    createdAt: time,
    updatedAt: time,
  }),
  UserStats: object({
    total: { ...count, description: 'Every note outside the trash' },
    pinned: count,
    archived: count,
    trashed: count,
    reminders: { ...count, description: 'Not sent yet' },
    checklists: count,
    labels: count,
  }),
  Label: object({ id, name: { ...text, example: 'Work' } }),
  ChecklistItem: object({ id, text, isChecked: flag, position: count }),
  Attachment: object({
    id,
    url: text,
    kind: oneOf(ATTACHMENT_KINDS),
    originalName: text,
    mimeType: text,
    sizeBytes: count,
  }),
  Note: object(
    {
      id,
      title: { ...text, example: 'Trip to Hunza' },
      content: { ...text, description: 'Sanitized HTML; empty for a checklist' },
      contentText: { ...text, description: 'The plain text, which search uses' },
      type: oneOf(NOTE_TYPES),
      checklist: list(ref('ChecklistItem')),
      color: oneOf(NOTE_COLORS),
      labels: list(ref('Label')),
      isPinned: flag,
      isArchived: flag,
      trashedAt: orNull(time),
      position: { type: 'integer', description: 'The manual order, lowest first' },
      reminderAt: orNull(time),
      reminderSentAt: orNull(time),
      attachments: list(ref('Attachment')),
      createdAt: time,
      updatedAt: time,
      daysUntilPurge: { ...count, description: 'Only for a note in the trash' },
    },
    ['daysUntilPurge'],
  ),
  PaginatedNotes: object({
    items: list(ref('Note')),
    page: { type: 'integer', minimum: 1 },
    limit: { type: 'integer', minimum: 1 },
    total: { ...count, description: 'On all pages together' },
  }),
  ExportFile: object({
    version: { type: 'integer', enum: [1] },
    exportedAt: time,
    notes: list(
      object({
        title: text,
        type: oneOf(NOTE_TYPES),
        content: text,
        checklist: list(object({ text, isChecked: flag })),
        color: oneOf(NOTE_COLORS),
        labels: list({ ...text, description: 'A label name' }),
        isPinned: flag,
        isArchived: flag,
        reminderAt: orNull(time),
        attachments: list(object({ name: text, url: text })),
        createdAt: time,
        updatedAt: time,
      }),
    ),
  }),

  RegisterBody: requestSchema(registerBodySchema),
  LoginBody: requestSchema(loginBodySchema),
  ForgotPasswordBody: requestSchema(forgotPasswordBodySchema),
  ResetPasswordBody: requestSchema(resetPasswordBodySchema),
  UpdateProfileBody: requestSchema(updateProfileBodySchema),
  UpdatePreferencesBody: requestSchema(updatePreferencesBodySchema),
  ChangePasswordBody: requestSchema(changePasswordBodySchema),
  DeleteAccountBody: requestSchema(deleteAccountBodySchema),
  CreateNoteBody: requestSchema(createNoteBodySchema),
  UpdateNoteBody: requestSchema(updateNoteBodySchema),
  ReorderNotesBody: requestSchema(reorderNotesBodySchema),
  PinNoteBody: requestSchema(pinNoteBodySchema),
  SetNoteLabelsBody: requestSchema(setNoteLabelsBodySchema),
  ChecklistItemStateBody: requestSchema(checklistItemStateBodySchema),
  ReminderBody: requestSchema(reminderBodySchema),
  LabelBody: requestSchema(labelBodySchema),
  AiTitleBody: requestSchema(titleBodySchema),
  AiGrammarBody: requestSchema(grammarBodySchema),
  AiTagsBody: requestSchema(tagsBodySchema),
  AssistantBody: requestSchema(assistantBodySchema),
};

const responses = {
  Done: answer('Done', NOTHING),
  Health: answer(
    'The server is up',
    object({
      status: oneOf(['ok']),
      db: oneOf(['up', 'down']),
      uptime: { ...count, description: 'In seconds' },
      timestamp: time,
    }),
  ),
  User: answer('The user', object({ user: ref('User') })),
  Stats: answer('The counts', object({ stats: ref('UserStats') })),
  Note: answer('The note', object({ note: ref('Note') })),
  Notes: answer('One page of notes', ref('PaginatedNotes')),
  DueReminders: answer(
    'The notes whose reminder fell due',
    object({
      notes: list(ref('Note')),
      checkedAt: { ...time, description: 'Send it as `since` next time' },
    }),
  ),
  TrashEmptied: answer('The trash is empty', object({ deletedCount: count })),
  Imported: answer(
    'What was imported and what was left out',
    object({
      imported: count,
      skipped: count,
      errors: list(
        object({
          note: { type: 'integer', nullable: true, description: 'Its place in the file, from 1' },
          message: text,
        }),
      ),
    }),
  ),
  Label: answer('The label', object({ label: ref('Label') })),
  Labels: answer('The labels, sorted by name', object({ labels: list(ref('Label')) })),
  LabelDeleted: answer('The label is gone', object({ notesUpdated: count })),
  AiTitle: answer('A suggested title', object({ title: text })),
  AiGrammar: answer(
    'The corrected note; nothing is saved',
    object({ content: { ...text, description: 'Sanitized HTML' }, changed: flag }),
  ),
  AiTags: answer(
    'Up to three labels',
    object({
      labels: list(
        object({
          id: { ...text, nullable: true, description: 'Null for a new label' },
          name: text,
        }),
      ),
    }),
  ),
  Assistant: answer(
    'The reply, and what was changed',
    object({
      reply: text,
      actions: list(
        object({ tool: text, noteId: id, summary: { ...text, example: 'Archived "Trip"' } }),
      ),
    }),
  ),

  Invalid: failure(VALIDATION),
  InvalidNote: failure(`${VALIDATION} \`NOTE_EMPTY\`: it needs a title or some content.`),
  InvalidReminder: failure(
    `${VALIDATION} \`REMINDER_IN_PAST\`, \`REMINDER_TOO_FAR\` (over ten years ahead).`,
  ),
  InvalidLink: failure(`${VALIDATION} \`TOKEN_INVALID\`, \`TOKEN_EXPIRED\`, \`TOKEN_USED\`.`),
  InvalidPassword: failure(`${VALIDATION} \`INVALID_PASSWORD\`: the current password is wrong.`),
  InvalidImport: failure(
    '`FILE_REQUIRED`, `INVALID_FILE_TYPE`, `INVALID_UPLOAD`, or `INVALID_IMPORT_FILE`: not an ' +
      'Inkwell export.',
  ),
  InvalidFile: failure(
    `${VALIDATION} \`FILE_REQUIRED\`, \`INVALID_FILE_TYPE\`, \`INVALID_FILE\`, \`INVALID_UPLOAD\`.`,
  ),
  Unauthorized: failure(
    '`AUTH_REQUIRED`, `INVALID_TOKEN` (or expired), `SESSION_REVOKED`: log in first.',
  ),
  WrongLogin: failure('`INVALID_CREDENTIALS`: the email or the password is wrong.'),
  NoteNotFound: failure('`NOTE_NOT_FOUND`: also for a note of someone else.'),
  NoteOrLabelNotFound: failure('`NOTE_NOT_FOUND`, or `LABEL_NOT_FOUND`: a label is not yours.'),
  NoteOrItemNotFound: failure('`NOTE_NOT_FOUND` or `CHECKLIST_ITEM_NOT_FOUND`.'),
  NoteOrAttachmentNotFound: failure('`NOTE_NOT_FOUND` or `ATTACHMENT_NOT_FOUND`.'),
  LabelNotFound: failure('`LABEL_NOT_FOUND`: also for a label of someone else.'),
  EmailTaken: failure('`EMAIL_TAKEN`: this email address has an account.'),
  EmailAlreadyVerified: failure('`EMAIL_ALREADY_VERIFIED`: there is nothing to confirm.'),
  NoteInTrash: failure('`NOTE_IN_TRASH`: restore the note first.'),
  NoRoomForFile: failure(
    '`ATTACHMENT_LIMIT_REACHED`: it has five attachments. Or `NOTE_IN_TRASH`.',
  ),
  NoteNotInTrash: failure('`NOTE_NOT_IN_TRASH`: only for notes in the trash.'),
  LabelExists: failure('`LABEL_EXISTS`: you have a label with this name.'),
  LabelExistsOrLimit: failure('`LABEL_EXISTS`, or `LABEL_LIMIT_REACHED`: you have 100 labels.'),
  FileTooLarge: failure('`FILE_TOO_LARGE`: the file is over the limit.'),
  TooManyRequests: failure('`TOO_MANY_REQUESTS`: wait as long as `Retry-After` says (seconds).'),
  EmailSentRecently: failure(
    '`EMAIL_SENT_RECENTLY`: one email a minute. Or `TOO_MANY_REQUESTS`: see `Retry-After`.',
  ),
  AiBusy: failure('`AI_BUSY`: the AI service is at its limit. Or `TOO_MANY_REQUESTS`.'),
  EmailNotSent: failure('`EMAIL_NOT_SENT`: the mail server refused.'),
  AiFailed: failure('`AI_FAILED`: the AI service failed or took too long.'),
  UploadFailed: failure('`UPLOAD_FAILED`: the file store failed or took too long.'),
  UploadsUnavailable: failure('`UPLOADS_UNAVAILABLE`: this server has no file store.'),
  EmailUnavailable: failure('`EMAIL_UNAVAILABLE`: this server has no email settings.'),
  AiUnavailable: failure('`AI_UNAVAILABLE`: this server has no AI key.'),
};

export const components = {
  securitySchemes: {
    cookieAuth: {
      type: 'apiKey',
      in: 'cookie',
      name: 'token',
      description: 'An httpOnly cookie, set by registering or logging in.',
    },
  },
  schemas,
  responses,
  parameters: {
    ...parameters('path', checklistItemParamsSchema, {
      id: 'The id of the note or label',
      itemId: 'The id of the checklist item',
    }),
    ...parameters('path', attachmentParamsSchema, {
      id: 'The id of the note or label',
      attId: 'The id of the attachment',
    }),
    ...parameters('query', listNotesQuerySchema, {
      page: 'The page, from 1',
      limit: 'Notes on a page',
      view: 'Which notes: outside the archive and trash, in one of them, or with a reminder',
      q: 'Words to search for in titles and text',
      color: 'Only this colour',
      type: 'Only this type',
      label: 'Only with this label (its id)',
      sort: 'Without it, pinned notes come first, then the manual order (best matches for a search)',
      order: 'The direction of `sort`',
    }),
    ...parameters('query', dueRemindersQuerySchema, {
      since: 'The last `checkedAt`; leave it out the first time. Looks back a day at most',
    }),
    ...parameters('query', exportQuerySchema, { format: 'The kind of file' }),
    ...parameters('query', verifyEmailQuerySchema, { token: 'From the emailed link' }),
  },
};
