import type { Mailer } from '../config/mailer';
import type { AuthTokenType } from '../models/authToken.model';
import type { AuthTokenRecord, AuthTokenRepository } from '../repositories/authToken.repository';
import type { UserRecord } from '../types/user';
import { BadRequestError } from '../utils/AppError';
import type { EmailContent } from '../utils/emailTemplates';
import { generateToken, hashToken, TOKEN_PATTERN, tokenMatches } from '../utils/tokens';

export interface LinkKind {
  type: AuthTokenType;
  /** The frontend page the link opens. */
  path: string;
  /** How long the link works. */
  ttlMs: number;
  template: (values: { name: string; link: string }) => EmailContent;
}

/** One kind of single-use link: sending it by email, and checking it when it comes back. */
export interface EmailedLinks {
  /** Emails a new link; the user's older ones of this kind stop working. */
  send(user: Pick<UserRecord, 'id' | 'name' | 'email'>): Promise<void>;
  /** The stored token of a link that still works. Rejects with a 400 TOKEN_* otherwise. */
  check(token: string): Promise<AuthTokenRecord>;
  /** Uses the link up. Only one request can: the others get a 400 TOKEN_USED. */
  claim(record: AuthTokenRecord): Promise<void>;
}

export interface EmailedLinksDeps {
  authTokens: Pick<
    AuthTokenRepository,
    'replaceForUser' | 'findByHash' | 'markUsed' | 'deleteById'
  >;
  mailer: Pick<Mailer, 'send'>;
  /** Where the links go: the frontend's origin. */
  clientUrl: string;
}

export function invalidLinkError(): BadRequestError {
  return new BadRequestError('This link is not valid', 'TOKEN_INVALID');
}

function usedLinkError(): BadRequestError {
  return new BadRequestError('This link was already used', 'TOKEN_USED');
}

export function createEmailedLinks(
  { type, path, ttlMs, template }: LinkKind,
  { authTokens, mailer, clientUrl }: EmailedLinksDeps,
): EmailedLinks {
  return {
    async send(user) {
      const token = generateToken();
      const saved = await authTokens.replaceForUser(user.id, {
        type,
        tokenHash: hashToken(token),
        expiresAt: new Date(Date.now() + ttlMs),
      });
      const link = `${clientUrl}${path}?token=${token}`;
      try {
        await mailer.send(user.email, template({ name: user.name, link }));
      } catch (err) {
        // Nobody has this link, and it shouldn't make the user wait before trying again.
        await authTokens.deleteById(saved.id);
        throw err;
      }
    },

    async check(token) {
      if (!TOKEN_PATTERN.test(token)) throw invalidLinkError();
      const found = await authTokens.findByHash(type, hashToken(token));
      if (!found || !tokenMatches(token, found.tokenHash)) throw invalidLinkError();
      if (found.usedAt) throw usedLinkError();
      // MongoDB removes expired tokens, but not at once.
      if (found.expiresAt <= new Date()) {
        throw new BadRequestError('This link has expired', 'TOKEN_EXPIRED');
      }
      return found;
    },

    async claim(record) {
      if (!(await authTokens.markUsed(record.id, new Date()))) throw usedLinkError();
    },
  };
}
