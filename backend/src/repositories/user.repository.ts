import { isValidObjectId } from 'mongoose';
import type { IUserPreferences, LeanUser, UserModel } from '../models/user.model';
import type { UserRecord, UserWithPassword } from '../types/user';

export interface CreateUserData {
  name: string;
  email: string;
  passwordHash: string;
}

export type UpdateUserData = Partial<{
  name: string;
  avatarUrl: string;
  preferences: IUserPreferences;
  isVerified: boolean;
}>;

export interface UserRepository {
  create(data: CreateUserData): Promise<UserRecord>;
  /** The only method that returns the password hash: use it for login only. */
  findByEmail(email: string): Promise<UserWithPassword | null>;
  findById(id: string): Promise<UserRecord | null>;
  updateById(id: string, update: UpdateUserData): Promise<UserRecord | null>;
  incrementTokenVersion(id: string): Promise<UserRecord | null>;
  deleteById(id: string): Promise<boolean>;
}

/** Maps a lean Mongoose document to plain data with `id`, leaving the password hash out. */
export function toUserRecord(doc: LeanUser): UserRecord {
  return {
    id: doc._id.toString(),
    name: doc.name,
    email: doc.email,
    avatarUrl: doc.avatarUrl ?? null,
    preferences: { theme: doc.preferences.theme, viewMode: doc.preferences.viewMode },
    isVerified: doc.isVerified,
    tokenVersion: doc.tokenVersion,
    createdAt: doc.createdAt,
    updatedAt: doc.updatedAt,
  };
}

export function createUserRepository(UserModel: UserModel): UserRepository {
  return {
    async create(data) {
      const doc = await UserModel.create(data);
      return toUserRecord(doc.toObject<LeanUser>());
    },

    async findByEmail(email) {
      const doc = await UserModel.findOne({ email: email.trim().toLowerCase() })
        .select('+passwordHash')
        .lean<LeanUser>()
        .exec();
      return doc ? { ...toUserRecord(doc), passwordHash: doc.passwordHash } : null;
    },

    async findById(id) {
      // An id that isn't an ObjectId can't match: answer "not found" instead of a CastError.
      if (!isValidObjectId(id)) return null;
      const doc = await UserModel.findById(id).lean<LeanUser>().exec();
      return doc ? toUserRecord(doc) : null;
    },

    async updateById(id, update) {
      if (!isValidObjectId(id)) return null;
      const doc = await UserModel.findByIdAndUpdate(id, update, {
        returnDocument: 'after',
        runValidators: true,
      })
        .lean<LeanUser>()
        .exec();
      return doc ? toUserRecord(doc) : null;
    },

    async incrementTokenVersion(id) {
      if (!isValidObjectId(id)) return null;
      const doc = await UserModel.findByIdAndUpdate(
        id,
        { $inc: { tokenVersion: 1 } },
        { returnDocument: 'after' },
      )
        .lean<LeanUser>()
        .exec();
      return doc ? toUserRecord(doc) : null;
    },

    async deleteById(id) {
      if (!isValidObjectId(id)) return false;
      const result = await UserModel.deleteOne({ _id: id }).exec();
      return result.deletedCount === 1;
    },
  };
}
