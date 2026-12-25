import type { Mailer } from '../config/mailer';
import type { AuthTokenRepository } from '../repositories/authToken.repository';
import type { UserRepository } from '../repositories/user.repository';
import type { UserRecord } from '../types/user';
import { AppError, BadRequestError, ConflictError, TooManyRequestsError } from '../utils/AppError';
import { MS_PER_DAY } from '../utils/duration';
import { verifyEmailTemplate } from '../utils/emailTemplates';
import { generateToken, hashToken, TOKEN_PATTERN, tokenMatches } from '../utils/tokens';
import { accountGoneError } from './auth.service';
import { noRealtime, type RealtimeEmitter } from './realtime.service';

/** How long an emailed link works. */
export const VERIFY_TOKEN_TTL_MS = MS_PER_DAY;
/** The shortest time between two verification emails to one user. */
export const RESEND_INTERVAL_MS = 60_000;

export interface EmailVerificationService {
  /** The email after signing up. Never rejects: the account works without it. */
  sendFirst(user: UserRecord): Promise<void>;
  /** A new link; older ones stop working. At most one a minute. */
  resend(userId: string): Promise<void>;
  /** Confirms the address with the token from the link. Returns the user's id. */
  verify(token: string): Promise<string>;
}

export interface EmailVerificationDeps {
  users: Pick<UserRepository, 'findById' | 'updateById'>;
  authTokens: Omit<AuthTokenRepository, 'deleteAllByUser'>;
  mailer: Mailer;
  /** Where the links go: the frontend's origin. */
  clientUrl: string;
  realtime?: RealtimeEmitter;
}

function invalidLink(): BadRequestError {
  return new BadRequestError('This link is not valid', 'TOKEN_INVALID');
}

export function createEmailVerificationService({
  users,
  authTokens,
  mailer,
  clientUrl,
  realtime = noRealtime,
}: EmailVerificationDeps): EmailVerificationService {
  async function send(user: UserRecord): Promise<void> {
    const token = generateToken();
    const saved = await authTokens.replaceForUser(user.id, {
      type: 'verify_email',
      tokenHash: hashToken(token),
      expiresAt: new Date(Date.now() + VERIFY_TOKEN_TTL_MS),
    });
    const link = `${clientUrl}/verify-email?token=${token}`;
    try {
      await mailer.send(user.email, verifyEmailTemplate({ name: user.name, link }));
    } catch (err) {
      // Nobody has this link, and it shouldn't make the user wait before trying again.
      await authTokens.deleteById(saved.id);
      throw err;
    }
  }

  return {
    async sendFirst(user) {
      try {
        // Without SMTP this only logs that the email was skipped.
        await send(user);
      } catch {
        // The mailer has logged it. The app offers to send the email again.
      }
    },

    async resend(userId) {
      const user = await users.findById(userId);
      if (!user) throw accountGoneError();
      if (user.isVerified) {
        throw new ConflictError('Your email is already confirmed', 'EMAIL_ALREADY_VERIFIED');
      }
      if (!mailer.enabled) {
        throw new AppError('This server is not set up to send email', 503, 'EMAIL_UNAVAILABLE');
      }
      const last = await authTokens.findLatestForUser(userId, 'verify_email');
      const waitMs = last ? last.createdAt.getTime() + RESEND_INTERVAL_MS - Date.now() : 0;
      if (waitMs > 0) {
        const seconds = Math.ceil(waitMs / 1000);
        throw new TooManyRequestsError(
          `We just sent you an email. You can ask for another in ${seconds} ${seconds === 1 ? 'second' : 'seconds'}.`,
          'EMAIL_SENT_RECENTLY',
        );
      }
      await send(user);
    },

    async verify(token) {
      if (!TOKEN_PATTERN.test(token)) throw invalidLink();
      const found = await authTokens.findByHash('verify_email', hashToken(token));
      if (!found || !tokenMatches(token, found.tokenHash)) throw invalidLink();

      const now = new Date();
      const used = (): BadRequestError =>
        new BadRequestError('This link was already used', 'TOKEN_USED');
      if (found.usedAt) throw used();
      // MongoDB removes expired tokens, but not at once.
      if (found.expiresAt <= now) {
        throw new BadRequestError('This link has expired', 'TOKEN_EXPIRED');
      }
      if (!(await authTokens.markUsed(found.id, now))) throw used();
      if (!(await users.updateById(found.userId, { isVerified: true }))) throw invalidLink();
      realtime.emitToUser(found.userId, 'user:verified', {});
      return found.userId;
    },
  };
}
