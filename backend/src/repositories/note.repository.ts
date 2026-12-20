import { isValidObjectId, Types } from 'mongoose';
import type { LeanNote, NoteModel } from '../models/note.model';
import type { NoteRecord, NoteStats } from '../types/note';
import {
  buildNoteFilter,
  buildNoteSort,
  searchModeFor,
  type NoteListOptions,
  type SearchMode,
} from './noteQuery';

export interface NoteContentData {
  title: string;
  content: string;
  contentText: string;
}

export interface Pagination {
  page: number;
  limit: number;
}

export interface NoteRepository {
  /** The user's active notes matching the options; pinned first, newest first by default. */
  findAllByUser(
    userId: string,
    options: Pagination & NoteListOptions,
  ): Promise<{ items: NoteRecord[]; total: number }>;
  findByIdForUser(id: string, userId: string): Promise<NoteRecord | null>;
  create(userId: string, data: NoteContentData): Promise<NoteRecord>;
  updateForUser(
    id: string,
    userId: string,
    update: Partial<NoteContentData>,
  ): Promise<NoteRecord | null>;
  deleteForUser(id: string, userId: string): Promise<boolean>;
  /** Deletes every note of the user; returns how many. */
  deleteAllByUser(userId: string): Promise<number>;
  getStatsForUser(userId: string): Promise<NoteStats>;
}

/** Maps a lean Mongoose document to plain data with string ids. The owner id is left out. */
export function toNoteRecord(doc: LeanNote): NoteRecord {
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
    labels: doc.labels.map((label) => label.toString()),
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

/** Titles in dictionary order: "apple" before "Banana", "Note 2" before "Note 10". */
const TITLE_COLLATION = { locale: 'en', strength: 2, numericOrdering: true };

const NO_STATS: NoteStats = {
  total: 0,
  pinned: 0,
  archived: 0,
  trashed: 0,
  labels: 0,
  reminders: 0,
  checklists: 0,
};

const NOT_TRASHED = { $eq: ['$trashedAt', null] };

/** A $sum of the notes for which every condition holds. */
function countWhere(...conditions: (object | string)[]): { $sum: object } {
  return { $sum: { $cond: [{ $and: conditions }, 1, 0] } };
}

/** Every query is scoped by the owner: another user's note is simply "not found". */
export function createNoteRepository(NoteModel: NoteModel): NoteRepository {
  return {
    async findAllByUser(userId, { page, limit, ...options }) {
      if (!isValidObjectId(userId)) return { items: [], total: 0 };

      const run = async (mode: SearchMode): Promise<{ items: NoteRecord[]; total: number }> => {
        const filter = buildNoteFilter(userId, options, mode);
        const found = NoteModel.find(filter);
        if (options.sort === 'title') found.collation(TITLE_COLLATION);
        const [docs, total] = await Promise.all([
          found
            .sort(buildNoteSort(options, mode))
            .skip((page - 1) * limit)
            .limit(limit)
            .lean<LeanNote[]>()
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

    async findByIdForUser(id, userId) {
      // An id that isn't an ObjectId can't match: answer "not found" instead of a CastError.
      if (!isValidObjectId(id) || !isValidObjectId(userId)) return null;
      const doc = await NoteModel.findOne({ _id: id, user: userId }).lean<LeanNote>().exec();
      return doc ? toNoteRecord(doc) : null;
    },

    async create(userId, data) {
      const doc = await NoteModel.create({ ...data, user: userId });
      return toNoteRecord(doc.toObject<LeanNote>());
    },

    async updateForUser(id, userId, update) {
      if (!isValidObjectId(id) || !isValidObjectId(userId)) return null;
      const doc = await NoteModel.findOneAndUpdate(
        { _id: id, user: userId },
        { $set: update },
        { returnDocument: 'after', runValidators: true },
      )
        .lean<LeanNote>()
        .exec();
      return doc ? toNoteRecord(doc) : null;
    },

    async deleteForUser(id, userId) {
      if (!isValidObjectId(id) || !isValidObjectId(userId)) return false;
      const result = await NoteModel.deleteOne({ _id: id, user: userId }).exec();
      return result.deletedCount === 1;
    },

    async deleteAllByUser(userId) {
      if (!isValidObjectId(userId)) return 0;
      const result = await NoteModel.deleteMany({ user: userId }).exec();
      return result.deletedCount;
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
            labelSets: { $push: { $cond: [NOT_TRASHED, '$labels', []] } },
          },
        },
        {
          $project: {
            _id: 0,
            total: 1,
            pinned: 1,
            archived: 1,
            trashed: 1,
            reminders: 1,
            checklists: 1,
            labels: {
              $size: {
                $reduce: {
                  input: '$labelSets',
                  initialValue: [],
                  in: { $setUnion: ['$$value', '$$this'] },
                },
              },
            },
          },
        },
      ]).exec();
      return stats ?? NO_STATS;
    },
  };
}
