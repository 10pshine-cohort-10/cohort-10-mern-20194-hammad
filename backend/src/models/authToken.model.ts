import { model, Schema, type Model, type Types } from 'mongoose';

/** What an emailed link is for. */
export const AUTH_TOKEN_TYPES = ['verify_email', 'reset_password'] as const;
export type AuthTokenType = (typeof AUTH_TOKEN_TYPES)[number];

export interface IAuthToken {
  user: Types.ObjectId;
  type: AuthTokenType;
  /** sha256 of the token. The token itself only exists in the email. */
  tokenHash: string;
  expiresAt: Date;
  usedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

/** A token as returned by .lean(). */
export type LeanAuthToken = IAuthToken & { _id: Types.ObjectId };

export type AuthTokenModel = Model<IAuthToken>;

const authTokenSchema = new Schema<IAuthToken, AuthTokenModel>(
  {
    user: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    type: { type: String, enum: AUTH_TOKEN_TYPES, required: true },
    tokenHash: { type: String, required: true, unique: true },
    expiresAt: { type: Date, required: true },
    usedAt: { type: Date, default: null },
  },
  { timestamps: true },
);

// MongoDB deletes expired tokens by itself, within about a minute.
authTokenSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });
// A user's newest token of a type (the resend limit), and removing the older ones.
authTokenSchema.index({ user: 1, type: 1, createdAt: -1 });

export const AuthToken = model<IAuthToken, AuthTokenModel>('AuthToken', authTokenSchema);
