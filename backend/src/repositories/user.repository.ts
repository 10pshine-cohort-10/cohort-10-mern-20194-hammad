import { isValidObjectId } from 'mongoose';
import type { IUserPreferences, LeanUser, UserModel } from '../models/user.model';
import type { UserRecord, UserWithPassword } from '../types/user';
import { ConflictError } from '../utils/AppError';

export interface CreateUserData {
  name: string;
  email: string;
  passwordHash: string;
}

export type UpdateUserData = Partial<{
  name: string;
  /** Null removes it. */
  avatarUrl: string | null;
  isVerified: boolean;
}>;

/** The preferences to change; missing or undefined ones are kept. */
export type PreferencesUpdate = { [K in keyof IUserPreferences]?: IUserPreferences[K] | undefined };

export interface UserRepository {
  create(data: CreateUserData): Promise<UserRecord>;
  /** Returns the password hash: use it only to check a password. */
  findByEmail(email: string): Promise<UserWithPassword | null>;
  findById(id: string): Promise<UserRecord | null>;
  /** Returns the password hash: use it only to check a password. */
  findByIdWithPassword(id: string): Promise<UserWithPassword | null>;
  updateById(id: string, update: UpdateUserData): Promise<UserRecord | null>;
  /** Changes only the given preferences, so two devices can't undo each other's changes. */
  updatePreferences(id: string, update: PreferencesUpdate): Promise<UserRecord | null>;
  incrementTokenVersion(id: string): Promise<UserRecord | null>;
  /** Replaces the password hash. Returns false if there is no such user. */
  setPasswordHash(id: string, passwordHash: string): Promise<boolean>;
  /** Replaces the password hash and ends every session, in one atomic update. */
  changePassword(id: string, passwordHash: string): Promise<UserRecord | null>;
  deleteById(id: string): Promise<boolean>;
}

/** The 409 for an email that already has an account (from the service check or the index). */
export function emailTakenError(): ConflictError {
  return new ConflictError('An account with this email already exists', 'EMAIL_TAKEN', [
    { field: 'email', location: 'body', message: 'Email is already registered' },
  ]);
}

function isDuplicateKeyError(err: unknown): boolean {
  return typeof err === 'object' && err !== null && (err as { code?: unknown }).code === 11000;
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
      try {
        const doc = await UserModel.create(data);
        return toUserRecord(doc.toObject<LeanUser>());
      } catch (err) {
        // Two signups with the same email at once: the unique index stops the second.
        if (isDuplicateKeyError(err)) throw emailTakenError();
        throw err;
      }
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

    async findByIdWithPassword(id) {
      if (!isValidObjectId(id)) return null;
      const doc = await UserModel.findById(id).select('+passwordHash').lean<LeanUser>().exec();
      return doc ? { ...toUserRecord(doc), passwordHash: doc.passwordHash } : null;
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

    async updatePreferences(id, { theme, viewMode }) {
      if (!isValidObjectId(id)) return null;
      const doc = await UserModel.findByIdAndUpdate(
        id,
        {
          $set: {
            ...(theme !== undefined && { 'preferences.theme': theme }),
            ...(viewMode !== undefined && { 'preferences.viewMode': viewMode }),
          },
        },
        { returnDocument: 'after', runValidators: true },
      )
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

    async setPasswordHash(id, passwordHash) {
      if (!isValidObjectId(id)) return false;
      const result = await UserModel.updateOne({ _id: id }, { $set: { passwordHash } }).exec();
      return result.matchedCount === 1;
    },

    async changePassword(id, passwordHash) {
      if (!isValidObjectId(id)) return null;
      const doc = await UserModel.findByIdAndUpdate(
        id,
        { $set: { passwordHash }, $inc: { tokenVersion: 1 } },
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
