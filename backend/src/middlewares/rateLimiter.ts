import type { RequestHandler } from 'express';
import { rateLimit } from 'express-rate-limit';
import { TooManyRequestsError } from '../utils/AppError';
import { currentUserId } from '../utils/currentUserId';

/** At most this many requests a minute for each logged-in user. Use it after requireAuth. */
export function createUserRateLimiter(limit: number): RequestHandler {
  return rateLimit({
    windowMs: 60_000,
    limit,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    keyGenerator: (req) => currentUserId(req),
    handler: (req, _res, next) => {
      req.log.warn({ userId: currentUserId(req) }, 'rate_limit.hit');
      next(new TooManyRequestsError('Too many requests. Please try again in a minute.'));
    },
  });
}
