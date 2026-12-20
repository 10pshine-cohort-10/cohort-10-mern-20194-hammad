import type { Request } from 'express';
import { AppError } from './AppError';

/** The logged-in user's id. Without requireAuth that is a wiring bug (500), not a client error. */
export function currentUserId(req: Pick<Request, 'user'>): string {
  if (!req.user) throw new AppError('requireAuth must run before this handler');
  return req.user.id;
}
