import { z } from 'zod';
import { jsonSchemaOf, type AiTool, type AiToolCall } from '../../config/groq';
import { MAX_CHECKLIST_TEXT_LENGTH, MAX_TITLE_LENGTH } from '../../models/note.model';
import type { AssistantAction } from '../../types/ai';
import type { LabelRecord } from '../../types/label';
import type { NoteRecord } from '../../types/note';
import { AppError, NotFoundError } from '../../utils/AppError';
import { checklistToHtml, MAX_CHECKLIST_ITEMS } from '../../utils/checklist';
import { fromLocalTime, toLocalTime } from '../../utils/timeZone';
import { labelNameSchema } from '../../validators/label.schemas';
import { objectIdSchema } from '../../validators/common.schemas';
import { listNotesQuerySchema, MAX_SEARCH_LENGTH } from '../../validators/note.schemas';
import type { LabelService } from '../label.service';
import type { NoteService } from '../note.service';
import type { UserService } from '../user.service';

/** Whose notes, and in which time zone their "tomorrow at 8" is. */
export interface ToolContext {
  userId: string;
  timeZone: string;
}

export interface ToolResult {
  ok: boolean;
  /** For the model. */
  data: unknown;
  /** Set when a note was changed. */
  action?: AssistantAction;
}

export interface AssistantTools {
  definitions: AiTool[];
  /** Runs a tool the model asked for. A mistake or refusal comes back as `ok: false`. */
  run(context: ToolContext, call: AiToolCall['function']): Promise<ToolResult>;
}

export interface AssistantToolsDeps {
  noteService: Pick<
    NoteService,
    'list' | 'get' | 'create' | 'setReminder' | 'setLabels' | 'archive' | 'unarchive' | 'trash'
  >;
  labelService: Pick<LabelService, 'list' | 'create'>;
  userService: Pick<UserService, 'getStats'>;
}

const MAX_RESULTS = 8;
/** All results of a search together: Groq's free plan allows few tokens a minute. */
const MAX_RESULT_TEXT = 2400;

const noteArg = z
  .string()
  .trim()
  .min(1)
  .max(MAX_TITLE_LENGTH)
  .describe('The id of the note from search_notes or create_note, or its title');

const argSchemas = {
  search_notes: z.object({
    query: z
      .string()
      .trim()
      .transform((q) => q.slice(0, MAX_SEARCH_LENGTH))
      .optional()
      .describe('One to three keywords. Leave out to list the latest notes'),
    where: z
      .enum(['all', 'active', 'archived', 'trash', 'reminders'])
      .default('all')
      .describe('all = active and archived; reminders = notes with a reminder'),
    label: z.string().trim().min(1).optional().describe('Only notes with this label'),
  }),
  get_stats: z.object({}),
  create_note: z.object({
    title: z.string().trim().max(MAX_TITLE_LENGTH).default(''),
    text: z.string().max(20_000).default('').describe('Plain text; one paragraph a line'),
    checklist: z
      .array(z.string().max(MAX_CHECKLIST_TEXT_LENGTH))
      .max(MAX_CHECKLIST_ITEMS)
      .optional()
      .describe('For a to-do or shopping list: its items, instead of text'),
  }),
  set_reminder: z.object({
    note: noteArg,
    time: z.string().describe('In the time of the user: YYYY-MM-DDTHH:mm'),
  }),
  add_labels: z.object({
    note: noteArg,
    labels: z.array(labelNameSchema).min(1).max(5).describe('Missing labels are created'),
  }),
  archive_note: z.object({ note: noteArg }),
  unarchive_note: z.object({ note: noteArg }),
  trash_note: z.object({ note: noteArg }),
};

type ToolName = keyof typeof argSchemas;
type Args<N extends ToolName> = z.output<(typeof argSchemas)[N]>;
type Handlers = {
  [N in ToolName]: (context: ToolContext, args: Args<N>) => Promise<Omit<ToolResult, 'ok'>>;
};

const DESCRIPTIONS: Record<ToolName, string> = {
  search_notes: 'Find the notes of the user and read them.',
  get_stats: 'Count the notes, pinned, archived, trashed, reminders, checklists and labels.',
  create_note: 'Create a note or a checklist.',
  set_reminder: 'Set the reminder of a note, replacing the one it has.',
  add_labels: 'Add labels to a note, keeping the ones it has.',
  archive_note: 'Archive a note.',
  unarchive_note: 'Take a note out of the archive.',
  trash_note: 'Move a note to the trash. The user can restore it for some days.',
};

/** Several notes fit what the model wrote: the user has to choose. */
class AmbiguousNoteError extends AppError {
  constructor(readonly matches: NoteRecord[]) {
    super('Several notes match. Ask the user which one they mean.', 409, 'AMBIGUOUS_NOTE');
  }
}

const same = (a: string, b: string): boolean => a.trim().toLowerCase() === b.trim().toLowerCase();

/** What the user calls a note in a sentence. */
function nameOf(note: Pick<NoteRecord, 'title' | 'contentText'>): string {
  const name = note.title || note.contentText.split('\n')[0] || 'Untitled note';
  return `"${name.length > 60 ? `${name.slice(0, 60)}…` : name}"`;
}

export function createAssistantTools({
  noteService,
  labelService,
  userService,
}: AssistantToolsDeps): AssistantTools {
  function describe(note: NoteRecord, textLength: number, timeZone: string): object {
    const text =
      note.type === 'checklist'
        ? note.checklist.map((item) => `[${item.isChecked ? 'x' : ' '}] ${item.text}`).join('\n')
        : note.contentText;
    return {
      id: note.id,
      title: note.title,
      text: text.length > textLength ? `${text.slice(0, textLength)}…` : text,
      labels: note.labels.map((label) => label.name),
      ...(note.reminderAt && { reminder: toLocalTime(note.reminderAt, timeZone) }),
      ...(note.isPinned && { pinned: true }),
      ...(note.isArchived && { archived: true }),
      ...(note.trashedAt && { inTrash: true }),
      edited: toLocalTime(note.updatedAt, timeZone),
    };
  }

  /** Active notes, then archived ones. */
  async function searchBoth(
    userId: string,
    query: object,
  ): Promise<{ items: NoteRecord[]; total: number }> {
    const [active, archived] = await Promise.all(
      (['active', 'archived'] as const).map((view) =>
        noteService.list(userId, listNotesQuerySchema.parse({ ...query, view })),
      ),
    );
    return {
      items: [...(active?.items ?? []), ...(archived?.items ?? [])],
      total: (active?.total ?? 0) + (archived?.total ?? 0),
    };
  }

  /** The one note meant by an id or title. Never guesses between several. */
  async function findNote(userId: string, idOrTitle: string): Promise<NoteRecord> {
    if (objectIdSchema.safeParse(idOrTitle).success) return noteService.get(userId, idOrTitle);
    const q = idOrTitle.slice(0, MAX_SEARCH_LENGTH);
    const { items } = await searchBoth(userId, { q, limit: 50 });
    const exact = items.filter((note) => same(note.title, idOrTitle));
    const matches =
      exact.length > 0
        ? exact
        : items.filter((note) => note.title.toLowerCase().includes(idOrTitle.toLowerCase()));
    if (matches.length > 1) throw new AmbiguousNoteError(matches);
    if (!matches[0]) {
      throw new NotFoundError('No note has this title. Try search_notes.', 'NOTE_NOT_FOUND');
    }
    return matches[0];
  }

  /** A tool that changes one note: finds it, changes it, and says what was done. */
  async function change(
    { userId }: ToolContext,
    tool: ToolName,
    noteName: string,
    run: (note: NoteRecord) => Promise<string>,
  ): Promise<Omit<ToolResult, 'ok'>> {
    const note = await findNote(userId, noteName);
    const summary = await run(note);
    return { data: { done: summary, id: note.id }, action: { tool, noteId: note.id, summary } };
  }

  const handlers: Handlers = {
    async search_notes({ userId, timeZone }, { query, where, label }) {
      let labelId: string | undefined;
      if (label) {
        labelId = (await labelService.list(userId)).find((item) => same(item.name, label))?.id;
        if (!labelId) throw new NotFoundError('There is no label with this name');
      }
      const filters = {
        limit: MAX_RESULTS,
        ...(query && { q: query }),
        ...(labelId && { label: labelId }),
        ...(!query && where !== 'reminders' && where !== 'trash' && { sort: 'updated' }),
      };
      const { items, total } =
        where === 'all'
          ? await searchBoth(userId, filters)
          : await noteService.list(userId, listNotesQuerySchema.parse({ ...filters, view: where }));
      const shown = items.slice(0, MAX_RESULTS);
      const textLength = Math.floor(MAX_RESULT_TEXT / Math.max(1, shown.length));
      return { data: { total, notes: shown.map((note) => describe(note, textLength, timeZone)) } };
    },

    get_stats: async ({ userId }) => ({ data: await userService.getStats(userId) }),

    async create_note({ userId }, { title, text, checklist }) {
      const lines = text.split('\n').filter((line) => line.trim() !== '');
      const note = await noteService.create(
        userId,
        checklist && checklist.length > 0
          ? {
              title,
              content: '',
              type: 'checklist',
              checklist: checklist.map((item) => ({ text: item, isChecked: false })),
            }
          : { title, content: checklistToHtml(lines.map((line) => ({ text: line }))) },
      );
      const summary = `Created ${nameOf(note)}`;
      return {
        data: { done: summary, id: note.id },
        action: { tool: 'create_note', noteId: note.id, summary },
      };
    },

    async set_reminder(context, { note, time }) {
      const at = fromLocalTime(time, context.timeZone);
      if (!at) throw new AppError('Give the time as YYYY-MM-DDTHH:mm', 400, 'INVALID_TIME');
      return change(context, 'set_reminder', note, async (found) => {
        await noteService.setReminder(context.userId, found.id, at);
        return `Set a reminder on ${nameOf(found)} for ${toLocalTime(at, context.timeZone)}`;
      });
    },

    add_labels(context, { note, labels: names }) {
      return change(context, 'add_labels', note, async (found) => {
        const { userId } = context;
        const own = await labelService.list(userId);
        const added: LabelRecord[] = [];
        for (const name of names) {
          const known = [...own, ...added].find((label) => same(label.name, name));
          added.push(known ?? (await labelService.create(userId, name)));
        }
        const ids = new Set([...found.labels, ...added].map((label) => label.id));
        await noteService.setLabels(userId, found.id, [...ids]);
        const list = [...new Set(added.map((label) => label.name))].join(', ');
        return `Labelled ${nameOf(found)}: ${list}`;
      });
    },

    archive_note: (context, { note }) =>
      change(context, 'archive_note', note, async (found) => {
        await noteService.archive(context.userId, found.id);
        return `Archived ${nameOf(found)}`;
      }),

    unarchive_note: (context, { note }) =>
      change(context, 'unarchive_note', note, async (found) => {
        await noteService.unarchive(context.userId, found.id);
        return `Took ${nameOf(found)} out of the archive`;
      }),

    trash_note: (context, { note }) =>
      change(context, 'trash_note', note, async (found) => {
        await noteService.trash(context.userId, found.id);
        return `Moved ${nameOf(found)} to the trash`;
      }),
  };

  const runTool = async <N extends ToolName>(
    name: N,
    context: ToolContext,
    json: string,
  ): Promise<ToolResult> => {
    let raw: unknown;
    try {
      // Models write null for "not given".
      raw = JSON.parse(json || '{}', (_key, value: unknown) => value ?? undefined);
    } catch {
      return { ok: false, data: { error: 'The arguments are not valid JSON' } };
    }
    const args = argSchemas[name].safeParse(raw);
    if (!args.success) {
      const problems = args.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`);
      return { ok: false, data: { error: `Invalid arguments: ${problems.join('; ')}` } };
    }
    return { ok: true, ...(await handlers[name](context, args.data as Args<N>)) };
  };

  return {
    definitions: (Object.keys(argSchemas) as ToolName[]).map((name) => ({
      type: 'function',
      function: {
        name,
        description: DESCRIPTIONS[name],
        parameters: jsonSchemaOf(argSchemas[name], 'input'),
      },
    })),

    async run(context, { name, arguments: json }) {
      if (!Object.hasOwn(argSchemas, name)) {
        return { ok: false, data: { error: 'There is no such tool' } };
      }
      try {
        return await runTool(name as ToolName, context, json);
      } catch (err) {
        // Refusals of the services ("Choose a time in the future") are for the model to explain.
        if (!(err instanceof AppError) || err.statusCode >= 500) throw err;
        const matches =
          err instanceof AmbiguousNoteError
            ? err.matches.slice(0, MAX_RESULTS).map((n) => describe(n, 80, context.timeZone))
            : undefined;
        return { ok: false, data: { error: err.message, ...(matches && { matches }) } };
      }
    },
  };
}
