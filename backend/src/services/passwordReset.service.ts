import type { Logger } from 'pino';
import type { Mailer } from '../config/mailer';
import type { AuthTokenRepository } from '../repositories/authToken.repository';
import type { UserRepository } from '../repositories/user.repository';
import type { UserRecord } from '../types/user';
import { AppError } from '../utils/AppError';
import { resetPasswordTemplate } from '../utils/emailTemplates';
import type { PasswordHasher } from '../utils/password';
import type { ResetPasswordBody } from '../validators/auth.schemas';
import { createEmailedLinks, invalidLinkError } from './emailedLinks';
import { emailUnavailableError } from './emailVerification.service';
import { noRealtime, type RealtimeService } from './realtime.service';

/** How long an emailed link works. The email and the page say "30 minutes" too. */
export const RESET_TOKEN_TTL_MS = 30 * 60_000;
/** The shortest time between two reset emails to one user, unless the first link was used. */
export const RESET_INTERVAL_MS = 60_000;

export interface PasswordResetService {
  /**
   * Emails a link if the address has an account. Resolves the same way, and as fast, if it has
   * none, so it can't be used to find out who has an account.
   */
  requestReset(email: string): Promise<void>;
  /** Sets the password with the token from the link and ends every session. Returns the user's id. */
  reset(input: ResetPasswordBody): Promise<string>;
}

export interface PasswordResetDeps {
  users: Pick<UserRepository, 'findByEmail' | 'changePassword'>;
  authTokens: Omit<AuthTokenRepository, 'deleteAllByUser'>;
  passwords: Pick<PasswordHasher, 'hash'>;
  mailer: Mailer;
  /** Where the links go: the frontend's origin. */
  clientUrl: string;
  log: Pick<Logger, 'error'>;
  realtime?: Pick<RealtimeService, 'disconnectUser'>;
}

export function createPasswordResetService({
  users,
  authTokens,
  passwords,
  mailer,
  clientUrl,
  log,
  realtime = noRealtime,
}: PasswordResetDeps): PasswordResetService {
  const links = createEmailedLinks(
    {
      type: 'reset_password',
      path: '/reset-password',
      ttlMs: RESET_TOKEN_TTL_MS,
      template: resetPasswordTemplate,
    },
    { authTokens, mailer, clientUrl },
  );

  /** Never rejects: by now the request has been answered. */
  async function sendLink(user: UserRecord): Promise<void> {
    try {
      const last = await authTokens.findLatestForUser(user.id, 'reset_password');
      // Silently: an error here would give away that the account exists.
      if (last && !last.usedAt && last.createdAt.getTime() + RESET_INTERVAL_MS > Date.now()) return;
      await links.send(user);
    } catch (err) {
      // The mailer has already logged its own failures.
      if (!(err instanceof AppError)) log.error({ userId: user.id, err }, 'password_reset.failed');
    }
  }

  return {
    async requestReset(email) {
      if (!mailer.enabled) throw emailUnavailableError();
      const user = await users.findByEmail(email);
      // Not awaited, so the response takes as long as it does for an unknown address.
      if (user) void sendLink(user);
    },

    async reset({ token, password }) {
      const found = await links.check(token);
      const passwordHash = await passwords.hash(password);
      await links.claim(found);
      // This also bumps the tokenVersion, which ends every session.
      if (!(await users.changePassword(found.userId, passwordHash))) throw invalidLinkError();
      await authTokens.deleteUnused(found.userId, 'reset_password');
      realtime.disconnectUser(found.userId);
      return found.userId;
    },
  };
}
