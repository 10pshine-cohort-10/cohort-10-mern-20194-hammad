import type { Request, RequestHandler, Response } from 'express';
import type { AuthService } from '../services/auth.service';
import type { ApiSuccess } from '../types/api';
import type { PublicUser } from '../types/user';
import { AppError, UnauthorizedError } from '../utils/AppError';
import { asyncHandler } from '../utils/asyncHandler';
import { clearAuthCookie, setAuthCookie, type AuthCookieConfig } from '../utils/cookies';
import type { LoginBody, RegisterBody } from '../validators/auth.schemas';

export interface AuthControllerDeps {
  authService: AuthService;
  cookie: AuthCookieConfig;
}

export interface AuthController {
  register: RequestHandler;
  login: RequestHandler;
  logout: RequestHandler;
  me: RequestHandler;
}

type UserResponse = Response<ApiSuccess<{ user: PublicUser }>>;

/** The part after "@", so failed logins can be monitored without logging who tried. */
export function emailDomain(email: string): string {
  const at = email.lastIndexOf('@');
  return at === -1 ? 'unknown' : email.slice(at + 1);
}

/** req.user is set by requireAuth; a route without it is a wiring bug, not a client error. */
function requireUser(req: Request): NonNullable<Request['user']> {
  if (!req.user) throw new AppError('requireAuth must run before this handler');
  return req.user;
}

export function createAuthController({ authService, cookie }: AuthControllerDeps): AuthController {
  return {
    register: asyncHandler<object, unknown, RegisterBody>(async (req, res: UserResponse) => {
      const { user, token } = await authService.register(req.body);
      setAuthCookie(res, token, cookie);
      req.log.info({ userId: user.id, action: 'register' }, 'user.registered');
      res.status(201).json({ success: true, data: { user } });
    }),

    login: asyncHandler<object, unknown, LoginBody>(async (req, res: UserResponse) => {
      try {
        const { user, token } = await authService.login(req.body);
        setAuthCookie(res, token, cookie);
        req.log.info({ userId: user.id, action: 'login' }, 'user.logged_in');
        res.json({ success: true, data: { user } });
      } catch (err) {
        if (err instanceof UnauthorizedError) {
          req.log.warn(
            { emailDomain: emailDomain(req.body.email), action: 'login_failed' },
            'user.login_failed',
          );
        }
        throw err;
      }
    }),

    logout: (req, res) => {
      const { id } = requireUser(req);
      clearAuthCookie(res, cookie);
      req.log.info({ userId: id, action: 'logout' }, 'user.logged_out');
      res.json({ success: true, data: null });
    },

    me: asyncHandler(async (req, res: UserResponse) => {
      const user = await authService.getCurrentUser(requireUser(req).id);
      res.json({ success: true, data: { user } });
    }),
  };
}
