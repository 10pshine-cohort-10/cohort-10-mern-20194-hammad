import type { Request, RequestHandler } from 'express';
import type { UserRepository } from '../repositories/user.repository';
import type { UserRecord } from '../types/user';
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

/** Resolves to the token's user, or rejects with a 401. Shared by requireAuth and sockets. */
export type Authenticate = (token: string | undefined) => Promise<UserRecord>;

/**
 * Accepts only a valid session: a token that verifies, belongs to a user who still exists, and
 * carries that user's current tokenVersion (bumped to log out everywhere).
 */
export function createAuthenticate({ tokens, users }: RequireAuthDeps): Authenticate {
  return async (token) => {
    if (!token) throw new UnauthorizedError('Authentication required', 'AUTH_REQUIRED');

    const { sub, tv } = tokens.verify(token);
    const user = await users.findById(sub);
    if (!user) {
      throw new UnauthorizedError('Your session is invalid or has expired', 'INVALID_TOKEN');
    }
    if (user.tokenVersion !== tv) {
      throw new UnauthorizedError('Your session has ended, please log in again', 'SESSION_REVOKED');
    }
    return user;
  };
}

/**
 * Lets the request through only with a valid session. Sets req.user and tags every later log
 * line with the userId.
 */
export function createRequireAuth(deps: RequireAuthDeps): RequestHandler {
  const authenticate = createAuthenticate(deps);
  return asyncHandler(async (req, _res, next) => {
    const user = await authenticate(extractToken(req));
    req.user = { id: user.id, name: user.name, email: user.email };
    req.log = req.log.child({ userId: user.id });
    next();
  });
}
