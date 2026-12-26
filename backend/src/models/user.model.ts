import { Schema, model, type Model, type Types } from 'mongoose';

export const THEMES = ['light', 'dark', 'system'] as const;
export const VIEW_MODES = ['grid', 'list'] as const;

export type Theme = (typeof THEMES)[number];
export type ViewMode = (typeof VIEW_MODES)[number];

export interface IUserPreferences {
  theme: Theme;
  viewMode: ViewMode;
}

export interface IUser {
  name: string;
  email: string;
  /** bcrypt hash. Never selected unless asked for with select('+passwordHash'). */
  passwordHash: string;
  avatarUrl?: string | null;
  preferences: IUserPreferences;
  isVerified: boolean;
  /** Part of every JWT; bumping it invalidates all of the user's sessions. */
  tokenVersion: number;
  createdAt: Date;
  updatedAt: Date;
}

/** A user as returned by .lean() or toObject(). */
export type LeanUser = IUser & { _id: Types.ObjectId };

export type UserModel = Model<IUser>;

const preferencesSchema = new Schema<IUserPreferences>(
  {
    theme: { type: String, enum: THEMES, default: 'system' },
    viewMode: { type: String, enum: VIEW_MODES, default: 'grid' },
  },
  { _id: false },
);

const userSchema = new Schema<IUser, UserModel>(
  {
    name: { type: String, required: true, trim: true, minlength: 2, maxlength: 50 },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    passwordHash: { type: String, required: true, select: false },
    avatarUrl: { type: String },
    preferences: { type: preferencesSchema, default: () => ({}) },
    isVerified: { type: Boolean, default: false },
    tokenVersion: { type: Number, default: 0, min: 0 },
  },
  {
    timestamps: true,
    toJSON: {
      // Expose id instead of _id, and never serialize the password hash or tokenVersion.
      transform(_doc, ret: Record<string, unknown>) {
        ret.id = String(ret._id);
        delete ret._id;
        delete ret.__v;
        delete ret.passwordHash;
        delete ret.tokenVersion;
        return ret;
      },
    },
  },
);

export const User = model<IUser, UserModel>('User', userSchema);
