import { isValidObjectId } from 'mongoose';
import type { AuthTokenModel, AuthTokenType, LeanAuthToken } from '../models/authToken.model';

export interface AuthTokenRecord {
  id: string;
  userId: string;
  tokenHash: string;
  expiresAt: Date;
  usedAt: Date | null;
  createdAt: Date;
}

export interface CreateAuthTokenData {
  type: AuthTokenType;
  tokenHash: string;
  expiresAt: Date;
}

export interface AuthTokenRepository {
  /** Saves a new token; the user's older ones of that type stop working. */
  replaceForUser(userId: string, data: CreateAuthTokenData): Promise<AuthTokenRecord>;
  findByHash(type: AuthTokenType, tokenHash: string): Promise<AuthTokenRecord | null>;
  findLatestForUser(userId: string, type: AuthTokenType): Promise<AuthTokenRecord | null>;
  /** Marks the token used. False if it already was, so only one request can use it. */
  markUsed(id: string, now: Date): Promise<boolean>;
  deleteById(id: string): Promise<void>;
  /** The user's links of that type that still work stop working. Used ones stay, to say so. */
  deleteUnused(userId: string, type: AuthTokenType): Promise<void>;
  deleteAllByUser(userId: string): Promise<number>;
}

function toRecord(doc: LeanAuthToken): AuthTokenRecord {
  return {
    id: doc._id.toString(),
    userId: doc.user.toString(),
    tokenHash: doc.tokenHash,
    expiresAt: doc.expiresAt,
    usedAt: doc.usedAt,
    createdAt: doc.createdAt,
  };
}

export function createAuthTokenRepository(TokenModel: AuthTokenModel): AuthTokenRepository {
  return {
    async replaceForUser(userId, { type, tokenHash, expiresAt }) {
      await TokenModel.deleteMany({ user: userId, type }).exec();
      const doc = await TokenModel.create({ user: userId, type, tokenHash, expiresAt });
      return toRecord(doc.toObject<LeanAuthToken>());
    },

    async findByHash(type, tokenHash) {
      const doc = await TokenModel.findOne({ type, tokenHash }).lean<LeanAuthToken>().exec();
      return doc ? toRecord(doc) : null;
    },

    async findLatestForUser(userId, type) {
      if (!isValidObjectId(userId)) return null;
      const doc = await TokenModel.findOne({ user: userId, type })
        .sort({ createdAt: -1 })
        .lean<LeanAuthToken>()
        .exec();
      return doc ? toRecord(doc) : null;
    },

    async markUsed(id, now) {
      const result = await TokenModel.updateOne(
        { _id: id, usedAt: null },
        { $set: { usedAt: now } },
      ).exec();
      return result.modifiedCount === 1;
    },

    async deleteById(id) {
      await TokenModel.deleteOne({ _id: id }).exec();
    },

    async deleteUnused(userId, type) {
      if (!isValidObjectId(userId)) return;
      await TokenModel.deleteMany({ user: userId, type, usedAt: null }).exec();
    },

    async deleteAllByUser(userId) {
      if (!isValidObjectId(userId)) return 0;
      const result = await TokenModel.deleteMany({ user: userId }).exec();
      return result.deletedCount;
    },
  };
}
