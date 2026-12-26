import type { AuthTokenRepository } from '../repositories/authToken.repository';
import type { LabelRepository } from '../repositories/label.repository';
import type { NoteRepository } from '../repositories/note.repository';
import type { UserRepository } from '../repositories/user.repository';
import type { UserStats } from '../types/note';
import { toPublicUser, type PublicUser } from '../types/user';
import { BadRequestError } from '../utils/AppError';
import type { TokenService } from '../utils/jwt';
import type { PasswordHasher } from '../utils/password';
import type {
  ChangePasswordBody,
  DeleteAccountBody,
  UpdatePreferencesBody,
  UpdateProfileBody,
} from '../validators/user.schemas';
import { accountGoneError, type AuthResult } from './auth.service';
import { noRealtime, type RealtimeService } from './realtime.service';

export interface UserService {
  getProfile(userId: string): Promise<PublicUser>;
  updateProfile(userId: string, input: UpdateProfileBody): Promise<PublicUser>;
  updatePreferences(userId: string, input: UpdatePreferencesBody): Promise<PublicUser>;
  getStats(userId: string): Promise<UserStats>;
  /** Ends every session of the user; the returned token starts a new one for this client. */
  changePassword(userId: string, input: ChangePasswordBody): Promise<AuthResult>;
  /** Deletes the account and everything it owns. Returns how many notes were deleted. */
  deleteAccount(userId: string, input: DeleteAccountBody): Promise<number>;
}

export interface UserServiceDeps {
  users: Pick<
    UserRepository,
    | 'findById'
    | 'findByIdWithPassword'
    | 'updateById'
    | 'updatePreferences'
    | 'changePassword'
    | 'deleteById'
  >;
  notes: Pick<NoteRepository, 'getStatsForUser' | 'deleteAllByUser'>;
  labels: Pick<LabelRepository, 'countByUser' | 'deleteAllByUser'>;
  authTokens: Pick<AuthTokenRepository, 'deleteAllByUser' | 'deleteUnused'>;
  passwords: PasswordHasher;
  tokens: Pick<TokenService, 'sign'>;
  realtime?: Pick<RealtimeService, 'disconnectUser'>;
}

/**
 * A wrong password from someone already logged in. 400, not 401: the session is still valid,
 * and the client treats every 401 as "logged out".
 */
function wrongPasswordError(field: 'currentPassword' | 'password'): BadRequestError {
  return new BadRequestError('The password is incorrect', 'INVALID_PASSWORD', [
    { field, location: 'body', message: 'Password is incorrect' },
  ]);
}

export function createUserService({
  users,
  notes,
  labels,
  authTokens,
  passwords,
  tokens,
  realtime = noRealtime,
}: UserServiceDeps): UserService {
  async function checkPassword(
    userId: string,
    password: string,
    field: 'currentPassword' | 'password',
  ): Promise<void> {
    const user = await users.findByIdWithPassword(userId);
    if (!user) throw accountGoneError();
    if (!(await passwords.compare(password, user.passwordHash))) throw wrongPasswordError(field);
  }

  return {
    async getProfile(userId) {
      const user = await users.findById(userId);
      if (!user) throw accountGoneError();
      return toPublicUser(user);
    },

    async updateProfile(userId, { name }) {
      const user = await users.updateById(userId, { name });
      if (!user) throw accountGoneError();
      return toPublicUser(user);
    },

    async updatePreferences(userId, { theme, viewMode }) {
      const user = await users.updatePreferences(userId, { theme, viewMode });
      if (!user) throw accountGoneError();
      return toPublicUser(user);
    },

    async getStats(userId) {
      const [noteStats, labelCount] = await Promise.all([
        notes.getStatsForUser(userId),
        labels.countByUser(userId),
      ]);
      return { ...noteStats, labels: labelCount };
    },

    async changePassword(userId, { currentPassword, newPassword }) {
      await checkPassword(userId, currentPassword, 'currentPassword');
      const user = await users.changePassword(userId, await passwords.hash(newPassword));
      if (!user) throw accountGoneError();
      // A reset link that was emailed earlier must not undo this.
      await authTokens.deleteUnused(userId, 'reset_password');
      realtime.disconnectUser(userId);
      return {
        user: toPublicUser(user),
        token: tokens.sign({ sub: user.id, tv: user.tokenVersion }),
      };
    },

    async deleteAccount(userId, { password }) {
      await checkPassword(userId, password, 'password');
      // Notes first: if this fails halfway the account still exists, so the user can retry.
      // Steps that add collections owned by a user must delete them here.
      const deletedNotes = await notes.deleteAllByUser(userId);
      await labels.deleteAllByUser(userId);
      await authTokens.deleteAllByUser(userId);
      await users.deleteById(userId);
      realtime.disconnectUser(userId);
      return deletedNotes;
    },
  };
}
