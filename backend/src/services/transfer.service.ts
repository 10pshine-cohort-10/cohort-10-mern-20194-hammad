import { LABEL_NAME_COLLATION, MAX_LABELS_PER_USER } from '../models/label.model';
import { MAX_CONTENT_LENGTH } from '../models/note.model';
import type { LabelRepository } from '../repositories/label.repository';
import type { NoteImportData, NoteRepository } from '../repositories/note.repository';
import type { LabelRecord } from '../types/label';
import type { Download, ExportFormat, ImportProblem, ImportResult } from '../types/transfer';
import { BadRequestError, ConflictError } from '../utils/AppError';
import { MS_PER_DAY } from '../utils/duration';
import { noteFilename, toExportJson, toMarkdown, toPlainText } from '../utils/noteExport';
import {
  importFileSchema,
  importNoteSchema,
  type ImportNote,
} from '../validators/transfer.schemas';
import {
  checklistBody,
  isEmpty,
  MAX_REMINDER_YEARS,
  noteNotFound,
  textBody,
  type NoteBody,
} from './note.service';
import { noRealtime, type RealtimeEmitter } from './realtime.service';

/** The most notes one import takes. */
export const MAX_IMPORT_NOTES = 500;

export interface TransferService {
  exportNote(userId: string, noteId: string, format: ExportFormat): Promise<Download>;
  /** Every note outside the trash, as JSON, in the user's manual order. */
  exportAll(userId: string): Promise<Download & { count: number }>;
  /** Adds the notes of a JSON export. Bad notes are left out and reported, the rest go in. */
  importNotes(userId: string, file: Uint8Array): Promise<ImportResult>;
}

export interface TransferServiceDeps {
  notes: Pick<NoteRepository, 'findByIdForUser' | 'findAllForExport' | 'importForUser'>;
  labels: Pick<LabelRepository, 'findAllByUser' | 'create'>;
  realtime?: RealtimeEmitter;
}

function notAnExport(): BadRequestError {
  return new BadRequestError('This file is not an Inkwell export', 'INVALID_IMPORT_FILE', [
    { field: 'file', location: 'body', message: 'Choose a .json file exported from Inkwell' },
  ]);
}

/** The notes of an export file, not checked yet. */
function readFile(file: Uint8Array): unknown[] {
  let parsed: unknown;
  try {
    // Refuses anything that isn't UTF-8, and drops a byte order mark some editors add.
    parsed = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(file));
  } catch {
    throw notAnExport();
  }
  const result = importFileSchema.safeParse(parsed);
  if (!result.success) throw notAnExport();
  return result.data.notes;
}

type Checked = { note: ImportNote; body: NoteBody };

/** The note, sanitized, or what is wrong with it. */
function checkNote(value: unknown): Checked | string {
  const result = importNoteSchema.safeParse(value);
  if (!result.success) {
    const issue = result.error.issues[0];
    const field = issue?.path.join('.');
    return field ? `${field}: ${issue?.message}` : 'This is not a note';
  }
  const note = result.data;
  const body = note.type === 'checklist' ? checklistBody(note.checklist) : textBody(note.content);
  if (isEmpty(note.title, body.contentText)) return 'The note is empty';
  // Sanitizing can make it longer (links get attributes).
  if (body.content.length > MAX_CONTENT_LENGTH) return 'content: The note is too long';
  return { note, body };
}

/** Same name for the unique index: case doesn't matter, accents do. */
const sameName = new Intl.Collator(LABEL_NAME_COLLATION.locale, { sensitivity: 'accent' });

export function createTransferService({
  notes,
  labels,
  realtime = noRealtime,
}: TransferServiceDeps): TransferService {
  /** Finds the user's labels by name, creating the missing ones while there is room. */
  async function resolveLabels(
    userId: string,
    names: Iterable<string>,
  ): Promise<{ idOf: Map<string, string>; allFound: boolean }> {
    let owned = await labels.findAllByUser(userId);
    const find = (name: string): LabelRecord | undefined =>
      owned.find((label) => sameName.compare(label.name, name) === 0);

    const idOf = new Map<string, string>();
    let allFound = true;
    for (const name of new Set(names)) {
      let label = find(name);
      if (!label && owned.length < MAX_LABELS_PER_USER) {
        try {
          label = await labels.create(userId, name);
          owned.push(label);
          realtime.emitToUser(userId, 'label:changed', { action: 'created', label });
        } catch (err) {
          if (!(err instanceof ConflictError)) throw err;
          // Someone created it a moment ago.
          owned = await labels.findAllByUser(userId);
          label = find(name);
        }
      }
      if (label) idOf.set(name, label.id);
      else allFound = false;
    }
    return { idOf, allFound };
  }

  function toData({ note, body }: Checked, idOf: Map<string, string>, now: Date): NoteImportData {
    const latest = new Date(now.getTime() + MAX_REMINDER_YEARS * 365 * MS_PER_DAY);
    const reminderAt = note.reminderAt && note.reminderAt <= latest ? note.reminderAt : null;
    const past = (date: Date | undefined): Date => (date && date < now ? date : now);
    const labelIds = note.labels.flatMap((name) => idOf.get(name) ?? []);
    return {
      title: note.title,
      type: note.type,
      ...body,
      color: note.color,
      labels: [...new Set(labelIds)],
      // As in the app, an archived note isn't pinned.
      isPinned: note.isPinned && !note.isArchived,
      isArchived: note.isArchived,
      reminderAt,
      // A reminder that has passed was for back then: don't send it now.
      reminderSentAt: reminderAt && reminderAt <= now ? reminderAt : null,
      createdAt: past(note.createdAt ?? note.updatedAt),
      updatedAt: past(note.updatedAt ?? note.createdAt),
    };
  }

  return {
    async exportNote(userId, noteId, format) {
      const note = await notes.findByIdForUser(noteId, userId);
      if (!note) throw noteNotFound();
      const filename = noteFilename(note, format);
      if (format === 'json') return { filename, body: toExportJson([note], new Date()) };
      return { filename, body: format === 'md' ? toMarkdown(note) : toPlainText(note) };
    },

    async exportAll(userId) {
      const all = await notes.findAllForExport(userId);
      const now = new Date();
      return {
        filename: `inkwell-notes-${now.toISOString().slice(0, 10)}.json`,
        body: toExportJson(all, now),
        count: all.length,
      };
    },

    async importNotes(userId, file) {
      const values = readFile(file);
      const errors: ImportProblem[] = [];
      const accepted: Checked[] = [];
      values.slice(0, MAX_IMPORT_NOTES).forEach((value, index) => {
        const checked = checkNote(value);
        if (typeof checked === 'string') errors.push({ note: index + 1, message: checked });
        else accepted.push(checked);
      });
      if (values.length > MAX_IMPORT_NOTES) {
        errors.push({
          note: null,
          message: `Only the first ${MAX_IMPORT_NOTES} notes of a file are imported`,
        });
      }
      if (accepted.length === 0) return { imported: 0, skipped: values.length, errors };

      // Only now, so a file without a single good note creates no labels.
      const { idOf, allFound } = await resolveLabels(
        userId,
        accepted.flatMap(({ note }) => note.labels),
      );
      if (!allFound) {
        errors.push({
          note: null,
          message: `Some labels were left out: you can have at most ${MAX_LABELS_PER_USER}`,
        });
      }

      const now = new Date();
      const imported = await notes.importForUser(
        userId,
        accepted.map((checked) => toData(checked, idOf, now)),
      );
      if (imported > 0) realtime.emitToUser(userId, 'notes:changed', {});
      return { imported, skipped: values.length - imported, errors };
    },
  };
}
