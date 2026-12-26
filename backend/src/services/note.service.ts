import { noFiles, type FileRemover } from '../config/cloudinary';
import { MAX_TITLE_LENGTH } from '../models/note.model';
import type { LabelRepository } from '../repositories/label.repository';
import type {
  NoteBodyData,
  NoteContentData,
  NoteEditData,
  NotePosition,
  NoteRepository,
  NoteStateData,
} from '../repositories/note.repository';
import type { ChecklistItemRecord, DueReminders, NoteRecord, NoteView, Page } from '../types/note';
import { BadRequestError, ConflictError, NotFoundError } from '../utils/AppError';
import {
  checklistToHtml,
  checklistToText,
  normalizeChecklist,
  textToChecklist,
  type ChecklistItemInput,
} from '../utils/checklist';
import { MS_PER_DAY } from '../utils/duration';
import { htmlToText } from '../utils/htmlToText';
import { sanitizeNoteHtml } from '../utils/sanitize';
import type { CreateNoteBody, ListNotesQuery, UpdateNoteBody } from '../validators/note.schemas';
import { noRealtime, type RealtimeEmitter } from './realtime.service';

export interface NoteService {
  list(userId: string, query: ListNotesQuery): Promise<Page<NoteView>>;
  get(userId: string, noteId: string): Promise<NoteView>;
  create(userId: string, input: NewNoteInput): Promise<NoteRecord>;
  update(userId: string, noteId: string, input: UpdateNoteBody): Promise<NoteRecord>;
  /** A new note with the same content, colour, type, checklist and labels, but no files. */
  copy(userId: string, noteId: string): Promise<NoteRecord>;
  /** Saves a new manual order; every note must be the user's. */
  reorder(userId: string, items: NotePosition[]): Promise<void>;
  /** Ticks or unticks one item of a checklist note. */
  setChecklistItem(
    userId: string,
    noteId: string,
    itemId: string,
    isChecked: boolean,
  ): Promise<NoteRecord>;
  /** Sets a reminder, which must be in the future. Not an edit. */
  setReminder(userId: string, noteId: string, reminderAt: Date): Promise<NoteRecord>;
  clearReminder(userId: string, noteId: string): Promise<NoteRecord>;
  /**
   * The user's reminders that fell due after `since` (at most a day back), oldest first.
   * Without `since`, a first check: none, only the time to continue from.
   */
  dueReminders(userId: string, since?: Date): Promise<DueReminders>;
  /** Replaces a note's labels; every label must be the user's. */
  setLabels(userId: string, noteId: string, labelIds: string[]): Promise<NoteRecord>;
  /** Pinning an archived note also takes it out of the archive. */
  setPinned(userId: string, noteId: string, isPinned: boolean): Promise<NoteRecord>;
  /** Archiving also unpins. */
  archive(userId: string, noteId: string): Promise<NoteRecord>;
  unarchive(userId: string, noteId: string): Promise<NoteRecord>;
  /** Moves the note to the trash and unpins it. */
  trash(userId: string, noteId: string): Promise<void>;
  /** Puts a trashed note back where it was: on the dashboard or in the archive. */
  restore(userId: string, noteId: string): Promise<NoteRecord>;
  /** Deletes a trashed note for good. */
  deletePermanently(userId: string, noteId: string): Promise<void>;
  /** Deletes everything in the trash for good; returns how many notes. */
  emptyTrash(userId: string): Promise<number>;
}

/** A new note: a text note unless type says otherwise; labelIds must be the user's labels. */
export type NewNoteInput = Pick<CreateNoteBody, 'title' | 'content'> &
  Partial<Pick<CreateNoteBody, 'type' | 'checklist' | 'labelIds'>>;

export interface NoteServiceDeps {
  notes: NoteRepository;
  labels: Pick<LabelRepository, 'countOwnedByUser'>;
  trashRetentionDays: number;
  /** Tells the user's other tabs about every change. */
  realtime?: RealtimeEmitter;
  /** Deletes the files of notes that are deleted for good. */
  files?: FileRemover;
}

/** Same answer for "doesn't exist" and "belongs to someone else", so ids can't be probed. */
export function noteNotFound(): NotFoundError {
  return new NotFoundError('Note not found', 'NOTE_NOT_FOUND');
}

export function noteInTrash(): ConflictError {
  return new ConflictError('This note is in the trash. Restore it first.', 'NOTE_IN_TRASH');
}

function noteNotInTrash(): ConflictError {
  return new ConflictError('This note is not in the trash', 'NOTE_NOT_IN_TRASH');
}

/** Like noteNotFound: a label that doesn't exist and someone else's look the same. */
function labelsNotFound(): NotFoundError {
  return new NotFoundError('Some of these labels were not found', 'LABEL_NOT_FOUND', [
    { field: 'labelIds', location: 'body', message: 'Some of these labels were not found' },
  ]);
}

function emptyNote(): BadRequestError {
  return new BadRequestError('A note needs a title or some content', 'NOTE_EMPTY', [
    { field: 'title', location: 'body', message: 'Add a title or some content' },
  ]);
}

function reminderInPast(): BadRequestError {
  return new BadRequestError('Choose a time in the future', 'REMINDER_IN_PAST', [
    { field: 'reminderAt', location: 'body', message: 'Choose a time in the future' },
  ]);
}

function reminderTooFar(): BadRequestError {
  return new BadRequestError(
    `Choose a time within ${MAX_REMINDER_YEARS} years`,
    'REMINDER_TOO_FAR',
    [
      {
        field: 'reminderAt',
        location: 'body',
        message: `Choose a time within ${MAX_REMINDER_YEARS} years`,
      },
    ],
  );
}

/** How far ahead a reminder may be set. */
export const MAX_REMINDER_YEARS = 10;

function itemNotFound(): NotFoundError {
  return new NotFoundError('Checklist item not found', 'CHECKLIST_ITEM_NOT_FOUND');
}

/** Sanitizes the HTML and derives its plain text. */
function prepareContent(html: string): Pick<NoteContentData, 'content' | 'contentText'> {
  const content = sanitizeNoteHtml(html);
  return { content, contentText: htmlToText(content) };
}

export type NoteBody = Omit<NoteBodyData, 'title' | 'type'>;

/** A text note's body: its HTML, and no checklist. */
export function textBody(html: string): NoteBody {
  return { ...prepareContent(html), checklist: [] };
}

/** A checklist note's body: its items, no HTML, and the items' text for search. */
export function checklistBody(items: readonly ChecklistItemInput[]): NoteBody {
  const checklist = normalizeChecklist(items);
  return { content: '', contentText: checklistToText(checklist), checklist };
}

/**
 * The body an edit leads to: new content or items if sent (whichever the note's type uses),
 * or the old ones converted if only the type changed. Undefined when the body stays as it is.
 */
function editedBody(
  existing: NoteRecord,
  nextType: NoteRecord['type'],
  { content, checklist }: Pick<UpdateNoteBody, 'content' | 'checklist'>,
): NoteBody | undefined {
  if (nextType === 'checklist') {
    if (checklist !== undefined) return checklistBody(checklist);
    if (existing.type !== 'checklist') return checklistBody(textToChecklist(existing.contentText));
    return undefined;
  }
  if (content !== undefined) return textBody(content);
  if (existing.type !== 'text') return textBody(checklistToHtml(existing.checklist));
  return undefined;
}

function itemInputs(items: readonly ChecklistItemRecord[]): ChecklistItemInput[] {
  return items.map(({ text, isChecked }) => ({ text, isChecked }));
}

const COPY_SUFFIX = ' (copy)';

/** "Plan" -> "Plan (copy)", kept within the title limit. An untitled note stays untitled. */
export function copyTitle(title: string): string {
  if (!title) return '';
  return title.slice(0, MAX_TITLE_LENGTH - COPY_SUFFIX.length) + COPY_SUFFIX;
}

export function isEmpty(title: string, contentText: string): boolean {
  return title.trim() === '' && contentText.trim() === '';
}

export function createNoteService({
  notes,
  labels,
  trashRetentionDays,
  realtime = noRealtime,
  files = noFiles,
}: NoteServiceDeps): NoteService {
  function withPurgeCountdown(note: NoteRecord): NoteView {
    if (!note.trashedAt) return note;
    const msLeft = note.trashedAt.getTime() + trashRetentionDays * MS_PER_DAY - Date.now();
    return { ...note, daysUntilPurge: Math.max(0, Math.ceil(msLeft / MS_PER_DAY)) };
  }

  function announce(
    userId: string,
    event: 'note:created' | 'note:updated' | 'note:restored',
    note: NoteRecord,
  ): NoteRecord {
    realtime.emitToUser(userId, event, { note });
    return note;
  }

  /** Why a change found nothing: the note is missing, or it is (not) in the trash. */
  async function explainMiss(userId: string, noteId: string): Promise<Error> {
    const note = await notes.findByIdForUser(noteId, userId);
    if (!note) return noteNotFound();
    return note.trashedAt ? noteInTrash() : noteNotInTrash();
  }

  /** Every id must be one of the user's labels. */
  async function checkLabels(userId: string, labelIds: string[]): Promise<void> {
    if (labelIds.length === 0) return;
    const owned = await labels.countOwnedByUser(userId, labelIds);
    if (owned !== new Set(labelIds).size) throw labelsNotFound();
  }

  async function setState(
    userId: string,
    noteId: string,
    state: Partial<NoteStateData>,
  ): Promise<NoteRecord> {
    const note = await notes.setStateForUser(noteId, userId, state);
    if (!note) throw await explainMiss(userId, noteId);
    return announce(userId, 'note:updated', note);
  }

  return {
    async list(userId, query) {
      const { items, total } = await notes.findAllByUser(userId, query);
      return { items: items.map(withPurgeCountdown), page: query.page, limit: query.limit, total };
    },

    async get(userId, noteId) {
      const note = await notes.findByIdForUser(noteId, userId);
      if (!note) throw noteNotFound();
      return withPurgeCountdown(note);
    },

    async create(userId, { title, content, type = 'text', checklist = [], labelIds = [] }) {
      const body = type === 'checklist' ? checklistBody(checklist) : textBody(content);
      if (isEmpty(title, body.contentText)) throw emptyNote();
      await checkLabels(userId, labelIds);
      const note = await notes.create(userId, {
        title,
        type,
        ...body,
        ...(labelIds.length > 0 && { labels: labelIds }),
      });
      return announce(userId, 'note:created', note);
    },

    async update(userId, noteId, { title, content, color, type, checklist }) {
      // A colour alone isn't an edit: it keeps the "last edited" time, like pinning does.
      const onlyColor = [title, content, type, checklist].every((value) => value === undefined);
      if (onlyColor && color !== undefined) return setState(userId, noteId, { color });

      const existing = await notes.findByIdForUser(noteId, userId);
      if (!existing) throw noteNotFound();
      if (existing.trashedAt) throw noteInTrash();

      const body = editedBody(existing, type ?? existing.type, { content, checklist });
      const update: NoteEditData = {
        ...(title !== undefined && { title }),
        ...(color !== undefined && { color }),
        ...(type !== undefined && { type }),
        ...body,
      };
      const nextTitle = update.title ?? existing.title;
      const nextText = update.contentText ?? existing.contentText;
      if (isEmpty(nextTitle, nextText)) throw emptyNote();

      // The note could be trashed or deleted between the read and the write.
      const updated = await notes.updateForUser(noteId, userId, update);
      if (!updated) throw await explainMiss(userId, noteId);
      return announce(userId, 'note:updated', updated);
    },

    async copy(userId, noteId) {
      const source = await notes.findByIdForUser(noteId, userId);
      if (!source) throw noteNotFound();
      if (source.trashedAt) throw noteInTrash();
      const copy = await notes.create(userId, {
        title: copyTitle(source.title),
        content: source.content,
        contentText: source.contentText,
        color: source.color,
        type: source.type,
        // New ids: the copy's items are its own.
        checklist: normalizeChecklist(itemInputs(source.checklist)),
        labels: source.labels.map((label) => label.id),
      });
      return announce(userId, 'note:created', copy);
    },

    async setChecklistItem(userId, noteId, itemId, isChecked) {
      const note = await notes.setChecklistItemForUser(noteId, userId, itemId, isChecked);
      if (note) return announce(userId, 'note:updated', note);
      const existing = await notes.findByIdForUser(noteId, userId);
      if (!existing) throw noteNotFound();
      if (existing.trashedAt) throw noteInTrash();
      throw itemNotFound();
    },

    async setReminder(userId, noteId, reminderAt) {
      const now = Date.now();
      if (reminderAt.getTime() <= now) throw reminderInPast();
      if (reminderAt.getTime() > now + MAX_REMINDER_YEARS * 365 * MS_PER_DAY) {
        throw reminderTooFar();
      }
      const note = await notes.setReminderForUser(noteId, userId, reminderAt);
      if (!note) throw await explainMiss(userId, noteId);
      return announce(userId, 'note:updated', note);
    },

    async clearReminder(userId, noteId) {
      const note = await notes.setReminderForUser(noteId, userId, null);
      if (!note) throw await explainMiss(userId, noteId);
      return announce(userId, 'note:updated', note);
    },

    async dueReminders(userId, since) {
      const now = new Date();
      if (!since) return { notes: [], checkedAt: now };
      // A client that was away for longer only hears about the last day.
      const earliest = new Date(now.getTime() - MS_PER_DAY);
      const from = since < earliest ? earliest : since;
      return { notes: await notes.findDueForUser(userId, from, now), checkedAt: now };
    },

    async setLabels(userId, noteId, labelIds) {
      await checkLabels(userId, labelIds);
      const note = await notes.setLabelsForUser(noteId, userId, labelIds);
      if (!note) throw await explainMiss(userId, noteId);
      return announce(userId, 'note:updated', note);
    },

    async reorder(userId, items) {
      if (!(await notes.reorderForUser(userId, items))) {
        // Same answer whether a note is missing or someone else's, so ids can't be probed.
        throw new NotFoundError('Some of these notes were not found', 'NOTE_NOT_FOUND');
      }
      realtime.emitToUser(userId, 'notes:reordered', { items });
    },

    setPinned(userId, noteId, isPinned) {
      return setState(userId, noteId, isPinned ? { isPinned, isArchived: false } : { isPinned });
    },

    archive(userId, noteId) {
      return setState(userId, noteId, { isArchived: true, isPinned: false });
    },

    unarchive(userId, noteId) {
      return setState(userId, noteId, { isArchived: false });
    },

    async trash(userId, noteId) {
      const state = { trashedAt: new Date(), isPinned: false };
      if (await notes.setStateForUser(noteId, userId, state)) {
        realtime.emitToUser(userId, 'note:deleted', { noteId, permanent: false });
        return;
      }
      // Already in the trash is fine (a repeated request), and its countdown doesn't restart.
      if (!(await notes.findByIdForUser(noteId, userId))) throw noteNotFound();
    },

    async restore(userId, noteId) {
      const note = await notes.restoreForUser(noteId, userId);
      if (!note) throw await explainMiss(userId, noteId);
      return announce(userId, 'note:restored', note);
    },

    async deletePermanently(userId, noteId) {
      const deleted = await notes.deleteTrashedForUser(noteId, userId);
      if (!deleted) throw await explainMiss(userId, noteId);
      void files.remove(deleted.files);
      realtime.emitToUser(userId, 'note:deleted', { noteId, permanent: true });
    },

    async emptyTrash(userId) {
      const deleted = await notes.deleteAllTrashedByUser(userId);
      void files.remove(deleted.files);
      if (deleted.count > 0) realtime.emitToUser(userId, 'notes:changed', {});
      return deleted.count;
    },
  };
}
