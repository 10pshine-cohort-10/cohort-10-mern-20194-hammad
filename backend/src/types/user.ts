import type { IUserPreferences } from '../models/user.model';

/** A user as the repository returns it: plain data, `id` instead of `_id`, no password hash. */
export interface UserRecord {
  id: string;
  name: string;
  email: string;
  avatarUrl: string | null;
  preferences: IUserPreferences;
  isVerified: boolean;
  tokenVersion: number;
  createdAt: Date;
  updatedAt: Date;
}

/** Only returned by findByEmail, for checking a password at login. */
export type UserWithPassword = UserRecord & { passwordHash: string };

/** What the API sends to clients. */
export type PublicUser = Omit<UserRecord, 'tokenVersion'>;

/** The logged-in user attached to req.user by requireAuth. */
export interface AuthUser {
  id: string;
  name: string;
  email: string;
}

export function toPublicUser(user: UserRecord): PublicUser {
  const { tokenVersion, ...publicFields } = user;
  return publicFields;
}
