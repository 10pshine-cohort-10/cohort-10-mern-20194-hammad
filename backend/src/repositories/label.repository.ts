import { isValidObjectId, trusted } from 'mongoose';
import { LABEL_NAME_COLLATION, type LabelModel, type LeanLabel } from '../models/label.model';
import type { LabelRecord } from '../types/label';
import { ConflictError } from '../utils/AppError';

export interface LabelRepository {
  /** The user's labels, by name ("apple" before "Banana", "Week 2" before "Week 10"). */
  findAllByUser(userId: string): Promise<LabelRecord[]>;
  countByUser(userId: string): Promise<number>;
  /** How many of these ids are the user's labels (duplicates count once). */
  countOwnedByUser(userId: string, ids: string[]): Promise<number>;
  /** Throws 409 LABEL_EXISTS if the user has a label of that name (in any case). */
  create(userId: string, name: string): Promise<LabelRecord>;
  /** Null if there is no such label. Throws 409 LABEL_EXISTS like create. */
  renameForUser(id: string, userId: string, name: string): Promise<LabelRecord | null>;
  /** False if there is no such label. */
  deleteForUser(id: string, userId: string): Promise<boolean>;
  /** Deletes every label of the user; returns how many. */
  deleteAllByUser(userId: string): Promise<number>;
}

/** The 409 for a name the user already has (the unique index decides, so no race). */
export function labelExistsError(): ConflictError {
  return new ConflictError('You already have a label with this name', 'LABEL_EXISTS', [
    { field: 'name', location: 'body', message: 'You already have a label with this name' },
  ]);
}

function isDuplicateKeyError(err: unknown): boolean {
  return typeof err === 'object' && err !== null && (err as { code?: unknown }).code === 11000;
}

/** Sorting by name compares words like a person would; also numbers ("2" before "10"). */
const NAME_SORT_COLLATION = { ...LABEL_NAME_COLLATION, numericOrdering: true };

export function toLabelRecord(doc: Pick<LeanLabel, '_id' | 'name'>): LabelRecord {
  return { id: doc._id.toString(), name: doc.name };
}

/** Every query is scoped by the owner: another user's label is simply "not found". */
export function createLabelRepository(LabelModel: LabelModel): LabelRepository {
  async function rethrowDuplicate<T>(write: () => Promise<T>): Promise<T> {
    try {
      return await write();
    } catch (err) {
      if (isDuplicateKeyError(err)) throw labelExistsError();
      throw err;
    }
  }

  return {
    async findAllByUser(userId) {
      if (!isValidObjectId(userId)) return [];
      const docs = await LabelModel.find({ user: userId })
        .collation(NAME_SORT_COLLATION)
        .sort({ name: 1 })
        .select('name')
        .lean<Pick<LeanLabel, '_id' | 'name'>[]>()
        .exec();
      return docs.map(toLabelRecord);
    },

    async countByUser(userId) {
      if (!isValidObjectId(userId)) return 0;
      return LabelModel.countDocuments({ user: userId }).exec();
    },

    async countOwnedByUser(userId, ids) {
      const unique = [...new Set(ids)];
      if (!isValidObjectId(userId) || !unique.every((id) => isValidObjectId(id))) return 0;
      if (unique.length === 0) return 0;
      return LabelModel.countDocuments({ _id: trusted({ $in: unique }), user: userId }).exec();
    },

    create(userId, name) {
      return rethrowDuplicate(async () => {
        const doc = await LabelModel.create({ user: userId, name });
        return toLabelRecord(doc);
      });
    },

    async renameForUser(id, userId, name) {
      if (!isValidObjectId(id) || !isValidObjectId(userId)) return null;
      return rethrowDuplicate(async () => {
        const doc = await LabelModel.findOneAndUpdate(
          { _id: id, user: userId },
          { $set: { name } },
          { returnDocument: 'after', runValidators: true },
        )
          .lean<LeanLabel>()
          .exec();
        return doc ? toLabelRecord(doc) : null;
      });
    },

    async deleteForUser(id, userId) {
      if (!isValidObjectId(id) || !isValidObjectId(userId)) return false;
      const result = await LabelModel.deleteOne({ _id: id, user: userId }).exec();
      return result.deletedCount === 1;
    },

    async deleteAllByUser(userId) {
      if (!isValidObjectId(userId)) return 0;
      const result = await LabelModel.deleteMany({ user: userId }).exec();
      return result.deletedCount;
    },
  };
}
