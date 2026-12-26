import type { AuthUser } from './user';

// Adds req.user (set by the requireAuth middleware) to Express's Request type.
declare module 'express-serve-static-core' {
  interface Request {
    user?: AuthUser;
  }
}
