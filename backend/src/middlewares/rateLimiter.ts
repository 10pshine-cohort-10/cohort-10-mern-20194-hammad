import type { Request, RequestHandler } from 'express';
import { rateLimit, type Options, type RateLimitInfo } from 'express-rate-limit';
import { TooManyRequestsError } from '../utils/AppError';
import { currentUserId } from '../utils/currentUserId';
import { isHealthCheck } from './requestLogger';

const MINUTE_MS = 60_000;

/** How many requests each limiter lets through in its window; false turns it off. */
export interface RateLimits {
  /** Login, register, forgot and reset password together: 15 minutes, per IP address. */
  auth: number | false;
  /** All AI requests: one minute, per user. */
  ai: number | false;
  /** Everything except health checks: 15 minutes, per IP address. */
  api: number | false;
}

export const DEFAULT_RATE_LIMITS: RateLimits = { auth: 10, ai: 20, api: 300 };
export const NO_RATE_LIMITS: RateLimits = { auth: false, ai: false, api: false };

const passThrough: RequestHandler = (_req, _res, next) => next();

function minutesLeft(req: Request, windowMs: number): number {
  const { resetTime } = (req as Request & { rateLimit: RateLimitInfo }).rateLimit;
  const leftMs = resetTime ? resetTime.getTime() - Date.now() : windowMs;
  return Math.max(1, Math.ceil(leftMs / MINUTE_MS));
}

type LimiterOptions = Partial<Options> & { windowMs: number };

/** Counts in this process's memory. The refusal goes to the error handler as a 429. */
function createLimiter(
  name: keyof RateLimits,
  limit: number | false,
  { windowMs, ...options }: LimiterOptions,
): RequestHandler {
  if (limit === false) return passThrough;
  return rateLimit({
    windowMs,
    limit,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    // Without TRUST_PROXY an X-Forwarded-For header is ignored on purpose: anyone can send one.
    validate: { xForwardedForHeader: false },
    handler: (req, _res, next) => {
      req.log.warn({ limiter: name, userId: req.user?.id }, 'rate_limit.hit');
      const minutes = minutesLeft(req, windowMs);
      const wait = minutes === 1 ? 'a minute' : `${minutes} minutes`;
      next(new TooManyRequestsError(`Too many requests. Please try again in ${wait}.`));
    },
    ...options,
  });
}

export interface RateLimiters {
  auth: RequestHandler;
  /** Use it after requireAuth. */
  ai: RequestHandler;
  api: RequestHandler;
}

export function createRateLimiters(limits: RateLimits): RateLimiters {
  return {
    auth: createLimiter('auth', limits.auth, { windowMs: 15 * MINUTE_MS }),
    ai: createLimiter('ai', limits.ai, {
      windowMs: MINUTE_MS,
      keyGenerator: (req) => currentUserId(req),
    }),
    api: createLimiter('api', limits.api, { windowMs: 15 * MINUTE_MS, skip: isHealthCheck }),
  };
}
