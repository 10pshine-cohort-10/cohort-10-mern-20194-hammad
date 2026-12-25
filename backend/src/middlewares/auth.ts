import type { Request, RequestHandler } from 'express';
import type { UserRepository } from '../repositories/user.repository';
import { UnauthorizedError } from '../utils/AppError';
import { asyncHandler } from '../utils/asyncHandler';
import { AUTH_COOKIE_NAME } from '../utils/cookies';
import type { TokenService } from '../utils/jwt';

export interface RequireAuthDeps {
  tokens: TokenService;
  users: Pick<UserRepository, 'findById'>;
}

/** The JWT from the auth cookie, or else from an "Authorization: Bearer <token>" header. */
export function extractToken(req: Request): string | undefined {
  const cookies = req.cookies as Record<string, unknown> | undefined;
  const fromCookie = cookies?.[AUTH_COOKIE_NAME];
  if (typeof fromCookie === 'string' && fromCookie.length > 0) return fromCookie;

  const header = req.get('authorization');
  const match = header ? /^Bearer\s+(\S+)$/i.exec(header) : null;
  return match?.[1];
}

/**
 * Lets the request through only with a valid session: a token that verifies, belongs to a
 * user who still exists, and carries that user's current tokenVersion (bumped to log out
 * everywhere). Sets req.user and tags every later log line with the userId.
 */
export function createRequireAuth({ tokens, users }: RequireAuthDeps): RequestHandler {
  return asyncHandler(async (req, _res, next) => {
    const token = extractToken(req);
    if (!token) throw new UnauthorizedError('Authentication required', 'AUTH_REQUIRED');

    const { sub, tv } = tokens.verify(token);
    const user = await users.findById(sub);
    if (!user) {
      throw new UnauthorizedError('Your session is invalid or has expired', 'INVALID_TOKEN');
    }
    if (user.tokenVersion !== tv) {
      throw new UnauthorizedError('Your session has ended, please log in again', 'SESSION_REVOKED');
    }

    req.user = { id: user.id, name: user.name, email: user.email };
    req.log = req.log.child({ userId: user.id });
    next();
  });
}
