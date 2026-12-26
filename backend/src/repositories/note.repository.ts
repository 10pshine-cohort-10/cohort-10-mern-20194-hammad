import { isValidObjectId, trusted, Types } from 'mongoose';
import type { StoredFile } from '../config/cloudinary';
import type { LeanLabel } from '../models/label.model';
import type { IAttachment, INote, LeanNote, NoteModel } from '../models/note.model';
import type { NoteRecord, NoteStats } from '../types/note';
import type { ChecklistItemData } from '../utils/checklist';
import {
  buildNoteFilter,
  buildNoteSort,
  isTrashed,
  searchModeFor,
  type NoteListOptions,
  type SearchMode,
} from './noteQuery';

export interface NoteContentData {
  title: string;
  content: string;
  contentText: string;
}

/** What a note says: its title and either its text or its checklist. */
export interface NoteBodyData extends NoteContentData {
  type: INote['type'];
  /** An item with an id keeps it; a new item gets one. */
  checklist: ChecklistItemData[];
}

/** A new note: its content, and for a copy everything else that is copied. */
export type NoteCreateData = NoteContentData &
  Partial<Pick<NoteBodyData, 'type' | 'checklist'>> & {
    color?: INote['color'];
    labels?: string[];
  };

/** A note from an import file, with its own state and dates. */
export type NoteImportData = NoteBodyData &
  Pick<
    INote,
    | 'color'
    | 'isPinned'
    | 'isArchived'
    | 'reminderAt'
    | 'reminderSentAt'
    | 'createdAt'
    | 'updatedAt'
  > & { labels: string[] };

/** An edit: any of the note's body fields and its colour. */
export type NoteEditData = Partial<NoteBodyData & Pick<INote, 'color'>>;

/** A lean note whose label ids have been replaced by the labels' names. */
export type PopulatedLeanNote = Omit<LeanNote, 'labels'> & {
  labels: Pick<LeanLabel, '_id' | 'name'>[];
};

/** How a note looks and where it is kept. Changing it doesn't count as editing the note. */
export type NoteStateData = Pick<INote, 'isPinned' | 'isArchived' | 'trashedAt' | 'color'>;

/** A note's place in the manual order. */
export interface NotePosition {
  id: string;
  position: number;
}

/** A reminder the job has just marked as sent. */
export interface DueReminder {
  noteId: string;
  userId: string;
}

/** Notes that were deleted for good, and the uploaded files they leave behind. */
export interface DeletedNotes {
  count: number;
  files: StoredFile[];
}

/** The most reminders a request for due ones returns. */
export const MAX_DUE_REMINDERS = 50;
/** The most reminders one run of the job sends; the next run (a minute later) takes the rest. */
export const REMINDER_BATCH = 500;

export interface Pagination {
  page: number;
  limit: number;
}

export interface NoteRepository {
  /** The user's notes in one view (active by default) matching the options. */
  findAllByUser(
    userId: string,
    options: Pagination & NoteListOptions,
  ): Promise<{ items: NoteRecord[]; total: number }>;
  findByIdForUser(id: string, userId: string): Promise<NoteRecord | null>;
  /** Creates a note first in the manual order. */
  create(userId: string, data: NoteCreateData): Promise<NoteRecord>;
  /** Every note of the user outside the trash, in their manual order. */
  findAllForExport(userId: string): Promise<NoteRecord[]>;
  /**
   * Adds notes ahead of the user's others, keeping their order (the caller checks the labels
   * are the user's). Returns how many were saved.
   */
  importForUser(userId: string, items: NoteImportData[]): Promise<number>;
  /** Edits a note. Null if it doesn't exist or is in the trash. */
  updateForUser(id: string, userId: string, update: NoteEditData): Promise<NoteRecord | null>;
  /**
   * Ticks or unticks one item of a checklist note. Null if the note doesn't exist, is in the
   * trash, isn't a checklist or has no such item.
   */
  setChecklistItemForUser(
    id: string,
    userId: string,
    itemId: string,
    isChecked: boolean,
  ): Promise<NoteRecord | null>;
  /** Pins, archives, trashes or colours a note. Null if it doesn't exist or is in the trash. */
  setStateForUser(
    id: string,
    userId: string,
    state: Partial<NoteStateData>,
  ): Promise<NoteRecord | null>;
  /**
   * Replaces a note's labels (the caller checks they are the user's). Null if the note doesn't
   * exist or is in the trash. Not an edit: updatedAt stays.
   */
  setLabelsForUser(id: string, userId: string, labelIds: string[]): Promise<NoteRecord | null>;
  /**
   * Sets (a Date) or clears (null) a note's reminder; either way it hasn't been sent. Null if
   * the note doesn't exist or is in the trash. Not an edit: updatedAt stays.
   */
  setReminderForUser(
    id: string,
    userId: string,
    reminderAt: Date | null,
  ): Promise<NoteRecord | null>;
  /** The user's notes outside the trash whose reminder fell due after `since`, oldest first. */
  findDueForUser(userId: string, since: Date, now: Date): Promise<NoteRecord[]>;
  /**
   * Every user's reminders that are due and not sent yet, outside the trash: marks them sent
   * and returns them. For the reminders job only.
   */
  claimDueReminders(now: Date): Promise<DueReminder[]>;
  /** Takes a deleted label off all the user's notes; returns how many notes changed. */
  removeLabelFromAll(userId: string, labelId: string): Promise<number>;
  /** Takes a note out of the trash. Null if it isn't there. */
  restoreForUser(id: string, userId: string): Promise<NoteRecord | null>;
  /** Adds a file to a note. Null if the note doesn't exist, is in the trash or has `max` files. */
  addAttachmentForUser(
    id: string,
    userId: string,
    file: Omit<IAttachment, '_id'>,
    max: number,
  ): Promise<NoteRecord | null>;
  /** Null if the note doesn't exist, is in the trash or has no such file. */
  removeAttachmentForUser(
    id: string,
    userId: string,
    attachmentId: string,
  ): Promise<{ note: NoteRecord; file: StoredFile } | null>;
  /*
   * These delete notes for good. The caller deletes the files they leave behind.
   */
  /** Deletes one note, only from the trash. Null if it isn't there. */
  deleteTrashedForUser(id: string, userId: string): Promise<DeletedNotes | null>;
  /** Empties the user's trash. */
  deleteAllTrashedByUser(userId: string): Promise<DeletedNotes>;
  /**
   * Sets the positions in one batch, only if every note is the user's; false (and nothing
   * changed) otherwise. Doesn't change updatedAt.
   */
  reorderForUser(userId: string, items: NotePosition[]): Promise<boolean>;
  /** Deletes every user's notes trashed before the date. For the purge job only. */
  deleteTrashedBefore(cutoff: Date): Promise<DeletedNotes>;
  /** Deletes every note of the user. */
  deleteAllByUser(userId: string): Promise<DeletedNotes>;
  getStatsForUser(userId: string): Promise<NoteStats>;
}

/** Label names in the order a person would sort them ("2" before "10"). */
const labelOrder = new Intl.Collator('en', { sensitivity: 'base', numeric: true });

/** Fills in each label's name in the note queries below. */
const WITH_LABELS = { path: 'labels', select: 'name' } as const;

/**
 * Maps a lean Mongoose document, with its labels populated, to plain data with string ids.
 * The owner id is left out.
 */
export function toNoteRecord(doc: PopulatedLeanNote): NoteRecord {
  return {
    id: doc._id.toString(),
    title: doc.title,
    content: doc.content,
    contentText: doc.contentText,
    type: doc.type,
    checklist: doc.checklist.map((item) => ({
      id: item._id.toString(),
      text: item.text,
      isChecked: item.isChecked,
      position: item.position,
    })),
    color: doc.color,
    labels: doc.labels
      .map((label) => ({ id: label._id.toString(), name: label.name }))
      .sort((a, b) => labelOrder.compare(a.name, b.name)),
    isPinned: doc.isPinned,
    isArchived: doc.isArchived,
    trashedAt: doc.trashedAt,
    position: doc.position,
    reminderAt: doc.reminderAt,
    reminderSentAt: doc.reminderSentAt,
    // publicId stays on the server: it is only needed to delete the file from storage.
    attachments: doc.attachments.map((file) => ({
      id: file._id.toString(),
      url: file.url,
      kind: file.kind,
      originalName: file.originalName,
      mimeType: file.mimeType,
      sizeBytes: file.sizeBytes,
    })),
    createdAt: doc.createdAt,
    updatedAt: doc.updatedAt,
  };
}

/** Checklist items as stored: an existing item's id becomes its _id. */
function toChecklistDocs(
  items: readonly ChecklistItemData[],
): (Omit<ChecklistItemData, 'id'> & { _id?: string })[] {
  return items.map(({ id, ...item }) => (id === undefined ? item : { _id: id, ...item }));
}

/** The repository's write shape, with checklist ids renamed for MongoDB. */
function toDocFields<T extends { checklist?: readonly ChecklistItemData[] }>(
  data: T,
): Omit<T, 'checklist'> & { checklist?: ReturnType<typeof toChecklistDocs> } {
  const { checklist, ...rest } = data;
  return checklist === undefined ? rest : { ...rest, checklist: toChecklistDocs(checklist) };
}

/** Titles in dictionary order: "apple" before "Banana", "Note 2" before "Note 10". */
const TITLE_COLLATION = { locale: 'en', strength: 2, numericOrdering: true };

const NO_STATS: NoteStats = {
  total: 0,
  pinned: 0,
  archived: 0,
  trashed: 0,
  reminders: 0,
  checklists: 0,
};

const NONE_DELETED: DeletedNotes = { count: 0, files: [] };

const toStoredFile = ({ publicId, kind }: IAttachment): StoredFile => ({ publicId, kind });

const NOT_TRASHED = { $eq: ['$trashedAt', null] };

/** A $sum of the notes for which every condition holds. */
function countWhere(...conditions: (object | string)[]): { $sum: object } {
  return { $sum: { $cond: [{ $and: conditions }, 1, 0] } };
}

/**
 * Every query is scoped by the owner: another user's note is simply "not found". The one
 * exception is deleteTrashedBefore, which no request can reach.
 */
export function createNoteRepository(NoteModel: NoteModel): NoteRepository {
  /** Atomic: the filter decides in the same step whether the note may change. */
  async function changeOne(
    id: string,
    userId: string,
    where: Record<string, unknown>,
    change: Record<string, unknown>,
    options: { timestamps?: false } = {},
  ): Promise<NoteRecord | null> {
    if (!isValidObjectId(id) || !isValidObjectId(userId)) return null;
    const doc = await NoteModel.findOneAndUpdate({ _id: id, user: userId, ...where }, change, {
      returnDocument: 'after',
      runValidators: true,
      ...options,
    })
      .populate(WITH_LABELS)
      .lean<PopulatedLeanNote>()
      .exec();
    return doc ? toNoteRecord(doc) : null;
  }

  const updateOne = (
    id: string,
    userId: string,
    where: Record<string, unknown>,
    update: Record<string, unknown>,
    options?: { timestamps?: false },
  ): Promise<NoteRecord | null> => changeOne(id, userId, where, { $set: update }, options);

  /** Takes the filter as a function: Mongoose may change the object it gets. */
  async function deleteNotes(filter: () => Record<string, unknown>): Promise<DeletedNotes> {
    const withFiles = await NoteModel.find({
      ...filter(),
      'attachments.0': trusted({ $exists: true }),
    })
      .select('attachments')
      .lean<Pick<LeanNote, '_id' | 'attachments'>[]>()
      .exec();
    const { deletedCount: count } = await NoteModel.deleteMany(filter()).exec();
    if (withFiles.length === 0) return { count, files: [] };

    // A note that was restored in between is still there and needs its files.
    const kept = await NoteModel.find({
      _id: trusted({ $in: withFiles.map((note) => note._id) }),
    })
      .select('_id')
      .lean<Pick<LeanNote, '_id'>[]>()
      .exec();
    const keptIds = new Set(kept.map((note) => note._id.toString()));
    const deleted = withFiles.filter((note) => !keptIds.has(note._id.toString()));
    return { count, files: deleted.flatMap((note) => note.attachments.map(toStoredFile)) };
  }

  async function findOwned(id: string, userId: string): Promise<NoteRecord | null> {
    // An id that isn't an ObjectId can't match: answer "not found" instead of a CastError.
    if (!isValidObjectId(id) || !isValidObjectId(userId)) return null;
    const doc = await NoteModel.findOne({ _id: id, user: userId })
      .populate(WITH_LABELS)
      .lean<PopulatedLeanNote>()
      .exec();
    return doc ? toNoteRecord(doc) : null;
  }

  /** Where `count` new notes start to go before the user's first one (may be negative). */
  async function positionBeforeFirst(userId: string, count: number): Promise<number> {
    const first = await NoteModel.findOne({ user: userId })
      .sort({ position: 1 })
      .select('position')
      .lean<Pick<LeanNote, 'position'>>()
      .exec();
    return first ? first.position - count : 0;
  }

  return {
    async findAllByUser(userId, { page, limit, ...options }) {
      if (!isValidObjectId(userId)) return { items: [], total: 0 };

      // The reminders page: upcoming reminders soonest first, then past ones latest first.
      const remindersInOrder = async (
        mode: SearchMode,
      ): Promise<{ items: NoteRecord[]; total: number }> => {
        const now = new Date();
        const filter = buildNoteFilter(userId, options, mode);
        const upcomingFilter = { ...filter, reminderAt: trusted({ $gte: now }) };
        const pastFilter = { ...filter, reminderAt: trusted({ $lt: now }) };
        const [upcomingCount, pastCount] = await Promise.all([
          NoteModel.countDocuments(upcomingFilter).exec(),
          NoteModel.countDocuments(pastFilter).exec(),
        ]);
        const fetch = async (
          where: Record<string, unknown>,
          direction: 1 | -1,
          skip: number,
          take: number,
        ): Promise<NoteRecord[]> => {
          if (take <= 0) return [];
          const docs = await NoteModel.find(where)
            .sort({ reminderAt: direction, _id: direction })
            .skip(skip)
            .limit(take)
            .populate(WITH_LABELS)
            .lean<PopulatedLeanNote[]>()
            .exec();
          return docs.map(toNoteRecord);
        };
        const start = (page - 1) * limit;
        const upcoming = await fetch(
          upcomingFilter,
          1,
          start,
          Math.min(limit, upcomingCount - start),
        );
        const past = await fetch(
          pastFilter,
          -1,
          Math.max(0, start - upcomingCount),
          limit - upcoming.length,
        );
        return { items: [...upcoming, ...past], total: upcomingCount + pastCount };
      };

      const run = async (mode: SearchMode): Promise<{ items: NoteRecord[]; total: number }> => {
        // A chosen sort or a full-text search decides the order instead.
        if (options.view === 'reminders' && !options.sort && mode !== 'text') {
          return remindersInOrder(mode);
        }
        const filter = buildNoteFilter(userId, options, mode);
        const found = NoteModel.find(filter);
        if (options.sort === 'title') found.collation(TITLE_COLLATION);
        const [docs, total] = await Promise.all([
          found
            .sort(buildNoteSort(options, mode))
            .skip((page - 1) * limit)
            .limit(limit)
            .populate(WITH_LABELS)
            .lean<PopulatedLeanNote[]>()
            .exec(),
          NoteModel.countDocuments(filter).exec(),
        ]);
        return { items: docs.map(toNoteRecord), total };
      };

      const mode = searchModeFor(options.q);
      const result = await run(mode);
      // Full-text search only finds whole words: while the user is still typing one ("groc"),
      // look for the letters instead.
      return mode === 'text' && result.total === 0 ? run('substring') : result;
    },

    findByIdForUser: findOwned,

    async create(userId, data) {
      const position = await positionBeforeFirst(userId, 1);
      const doc = await NoteModel.create({ ...toDocFields(data), user: userId, position });
      const created = doc.toObject<LeanNote>();
      if (created.labels.length === 0) return toNoteRecord({ ...created, labels: [] });
      // Read it back for the labels' names.
      const withLabels = await findOwned(created._id.toString(), userId);
      return withLabels ?? toNoteRecord({ ...created, labels: [] });
    },

    async findAllForExport(userId) {
      if (!isValidObjectId(userId)) return [];
      const docs = await NoteModel.find({ user: userId, trashedAt: null })
        .sort({ position: 1, _id: -1 })
        .populate(WITH_LABELS)
        .lean<PopulatedLeanNote[]>()
        .exec();
      return docs.map(toNoteRecord);
    },

    async importForUser(userId, items) {
      if (!isValidObjectId(userId) || items.length === 0) return 0;
      const start = await positionBeforeFirst(userId, items.length);
      // Mongoose fills in createdAt and updatedAt only where they are missing.
      const docs = await NoteModel.insertMany(
        items.map((item, index) => ({
          ...toDocFields(item),
          user: userId,
          position: start + index,
        })),
        { ordered: false },
      );
      return docs.length;
    },

    updateForUser(id, userId, update) {
      return updateOne(id, userId, { trashedAt: null }, toDocFields(update));
    },

    setChecklistItemForUser(id, userId, itemId, isChecked) {
      if (!isValidObjectId(itemId)) return Promise.resolve(null);
      // The positional $ is the item the filter matched.
      return updateOne(
        id,
        userId,
        { trashedAt: null, type: 'checklist', 'checklist._id': itemId },
        { 'checklist.$.isChecked': isChecked },
      );
    },

    // timestamps: false keeps updatedAt, the "last edited" time that notes are sorted by.
    setStateForUser(id, userId, state) {
      return updateOne(id, userId, { trashedAt: null }, state, { timestamps: false });
    },

    setLabelsForUser(id, userId, labelIds) {
      return updateOne(
        id,
        userId,
        { trashedAt: null },
        { labels: labelIds },
        { timestamps: false },
      );
    },

    setReminderForUser(id, userId, reminderAt) {
      return updateOne(
        id,
        userId,
        { trashedAt: null },
        { reminderAt, reminderSentAt: null },
        { timestamps: false },
      );
    },

    async findDueForUser(userId, since, now) {
      if (!isValidObjectId(userId)) return [];
      const docs = await NoteModel.find({
        user: userId,
        trashedAt: null,
        reminderAt: trusted({ $gt: since, $lte: now }),
      })
        .sort({ reminderAt: 1, _id: 1 })
        .limit(MAX_DUE_REMINDERS)
        .populate(WITH_LABELS)
        .lean<PopulatedLeanNote[]>()
        .exec();
      return docs.map(toNoteRecord);
    },

    async claimDueReminders(now) {
      // A fresh object each time: Mongoose may change filters.
      const due = (): Record<string, unknown> => ({
        reminderSentAt: null,
        trashedAt: null,
        reminderAt: trusted({ $lte: now }),
      });
      const docs = await NoteModel.find(due())
        .sort({ reminderAt: 1 })
        .limit(REMINDER_BATCH)
        .select('user')
        .lean<Pick<LeanNote, '_id' | 'user'>[]>()
        .exec();
      if (docs.length === 0) return [];
      // Still due and unsent in the filter: a reminder moved or sent meanwhile isn't touched.
      await NoteModel.updateMany(
        { ...due(), _id: trusted({ $in: docs.map((doc) => doc._id) }) },
        { $set: { reminderSentAt: now } },
        { timestamps: false },
      ).exec();
      return docs.map((doc) => ({ noteId: doc._id.toString(), userId: doc.user.toString() }));
    },

    async removeLabelFromAll(userId, labelId) {
      if (!isValidObjectId(userId) || !isValidObjectId(labelId)) return 0;
      const result = await NoteModel.updateMany(
        { user: userId, labels: labelId },
        { $pull: { labels: labelId } },
        { timestamps: false },
      ).exec();
      return result.modifiedCount;
    },

    restoreForUser(id, userId) {
      return updateOne(id, userId, isTrashed(), { trashedAt: null }, { timestamps: false });
    },

    addAttachmentForUser(id, userId, file, max) {
      // No file at the last allowed place: there is room for one more.
      const hasRoom = { [`attachments.${max - 1}`]: trusted({ $exists: false }) };
      return changeOne(
        id,
        userId,
        { trashedAt: null, ...hasRoom },
        { $push: { attachments: file } },
      );
    },

    async removeAttachmentForUser(id, userId, attachmentId) {
      if (![id, userId, attachmentId].every((value) => isValidObjectId(value))) return null;
      const where = { trashedAt: null, 'attachments._id': attachmentId };
      const before = await NoteModel.findOne({ _id: id, user: userId, ...where })
        .select('attachments')
        .lean<Pick<LeanNote, 'attachments'>>()
        .exec();
      const file = before?.attachments.find((item) => item._id.toString() === attachmentId);
      if (!file) return null;
      const note = await changeOne(id, userId, where, {
        $pull: { attachments: { _id: attachmentId } },
      });
      return note && { note, file: toStoredFile(file) };
    },

    async deleteTrashedForUser(id, userId) {
      if (!isValidObjectId(id) || !isValidObjectId(userId)) return null;
      const note = await NoteModel.findOneAndDelete({ _id: id, user: userId, ...isTrashed() })
        .select('attachments')
        .lean<Pick<LeanNote, 'attachments'>>()
        .exec();
      return note && { count: 1, files: note.attachments.map(toStoredFile) };
    },

    async deleteAllTrashedByUser(userId) {
      if (!isValidObjectId(userId)) return NONE_DELETED;
      return deleteNotes(() => ({ user: userId, ...isTrashed() }));
    },

    async reorderForUser(userId, items) {
      const ids = items.map((item) => item.id);
      if (!isValidObjectId(userId) || !ids.every((id) => isValidObjectId(id))) return false;
      const owned = await NoteModel.countDocuments({
        _id: trusted({ $in: ids }),
        user: userId,
      }).exec();
      if (owned !== new Set(ids).size) return false;

      // The owner is in every filter too, so the batch can never touch another user's note.
      await NoteModel.bulkWrite(
        items.map(({ id, position }) => ({
          updateOne: {
            filter: { _id: id, user: userId },
            update: { $set: { position } },
            timestamps: false,
          },
        })),
        { ordered: false },
      );
      return true;
    },

    deleteTrashedBefore(cutoff) {
      // $lt only compares dates with dates, so notes outside the trash (null) never match.
      return deleteNotes(() => ({ trashedAt: trusted({ $lt: cutoff }) }));
    },

    async deleteAllByUser(userId) {
      if (!isValidObjectId(userId)) return NONE_DELETED;
      return deleteNotes(() => ({ user: userId }));
    },

    async getStatsForUser(userId) {
      if (!isValidObjectId(userId)) return NO_STATS;
      const [stats] = await NoteModel.aggregate<NoteStats>([
        // Unlike find(), aggregate() doesn't cast strings to ObjectIds.
        { $match: { user: new Types.ObjectId(userId) } },
        {
          $group: {
            _id: null,
            total: countWhere(NOT_TRASHED),
            pinned: countWhere(NOT_TRASHED, '$isPinned'),
            archived: countWhere(NOT_TRASHED, '$isArchived'),
            trashed: countWhere({ $ne: ['$trashedAt', null] }),
            reminders: countWhere(
              NOT_TRASHED,
              { $ne: ['$reminderAt', null] },
              { $eq: ['$reminderSentAt', null] },
            ),
            checklists: countWhere(NOT_TRASHED, { $eq: ['$type', 'checklist'] }),
          },
        },
        { $project: { _id: 0 } },
      ]).exec();
      return stats ?? NO_STATS;
    },
  };
}
