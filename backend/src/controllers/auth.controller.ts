import type { RequestHandler, Response } from 'express';
import type { AuthService } from '../services/auth.service';
import type { EmailVerificationService } from '../services/emailVerification.service';
import type { ApiSuccess } from '../types/api';
import type { PublicUser } from '../types/user';
import { UnauthorizedError } from '../utils/AppError';
import { asyncHandler } from '../utils/asyncHandler';
import { clearAuthCookie, setAuthCookie, type AuthCookieConfig } from '../utils/cookies';
import { currentUserId } from '../utils/currentUserId';
import type { LoginBody, RegisterBody, VerifyEmailQuery } from '../validators/auth.schemas';

export interface AuthControllerDeps {
  authService: AuthService;
  verification: Pick<EmailVerificationService, 'resend' | 'verify'>;
  cookie: AuthCookieConfig;
}

export interface AuthController {
  register: RequestHandler;
  login: RequestHandler;
  logout: RequestHandler;
  me: RequestHandler;
  verifyEmail: RequestHandler;
  resendVerification: RequestHandler;
}

type UserResponse = Response<ApiSuccess<{ user: PublicUser }>>;

/** The part after "@", so failed logins can be monitored without logging who tried. */
export function emailDomain(email: string): string {
  const at = email.lastIndexOf('@');
  return at === -1 ? 'unknown' : email.slice(at + 1);
}

export function createAuthController({
  authService,
  verification,
  cookie,
}: AuthControllerDeps): AuthController {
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
      const userId = currentUserId(req);
      clearAuthCookie(res, cookie);
      req.log.info({ userId, action: 'logout' }, 'user.logged_out');
      res.json({ success: true, data: null });
    },

    me: asyncHandler(async (req, res: UserResponse) => {
      const user = await authService.getCurrentUser(currentUserId(req));
      res.json({ success: true, data: { user } });
    }),

    // Works without a session: the link may be opened on another device.
    verifyEmail: asyncHandler(async (req, res: Response<ApiSuccess<null>>) => {
      const { token } = req.query as unknown as VerifyEmailQuery;
      const userId = await verification.verify(token);
      req.log.info({ userId, action: 'verify_email' }, 'user.email_verified');
      res.setHeader('Cache-Control', 'no-store');
      res.json({ success: true, data: null });
    }),

    resendVerification: asyncHandler(async (req, res: Response<ApiSuccess<null>>) => {
      const userId = currentUserId(req);
      await verification.resend(userId);
      req.log.info({ userId, action: 'resend_verification' }, 'user.verification_resent');
      res.json({ success: true, data: null });
    }),
  };
}
