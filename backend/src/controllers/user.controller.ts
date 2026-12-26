import type { Request, RequestHandler, Response } from 'express';
import type { UserService } from '../services/user.service';
import type { ApiSuccess } from '../types/api';
import type { UserStats } from '../types/note';
import type { PublicUser } from '../types/user';
import { BadRequestError } from '../utils/AppError';
import { asyncHandler } from '../utils/asyncHandler';
import { clearAuthCookie, setAuthCookie, type AuthCookieConfig } from '../utils/cookies';
import { currentUserId } from '../utils/currentUserId';
import type {
  ChangePasswordBody,
  DeleteAccountBody,
  UpdatePreferencesBody,
  UpdateProfileBody,
} from '../validators/user.schemas';

export interface UserControllerDeps {
  userService: UserService;
  cookie: AuthCookieConfig;
}

export interface UserController {
  getProfile: RequestHandler;
  updateProfile: RequestHandler;
  updatePreferences: RequestHandler;
  getStats: RequestHandler;
  changePassword: RequestHandler;
  deleteAccount: RequestHandler;
}

type UserResponse = Response<ApiSuccess<{ user: PublicUser }>>;

/** Runs a password-protected action, logging a warning when the password was wrong. */
async function withPasswordCheck<T>(
  req: Pick<Request, 'log' | 'user'>,
  action: string,
  run: () => Promise<T>,
): Promise<T> {
  try {
    return await run();
  } catch (err) {
    if (err instanceof BadRequestError && err.code === 'INVALID_PASSWORD') {
      req.log.warn({ userId: currentUserId(req), action }, 'user.password_check_failed');
    }
    throw err;
  }
}

export function createUserController({ userService, cookie }: UserControllerDeps): UserController {
  return {
    getProfile: asyncHandler(async (req, res: UserResponse) => {
      const userId = currentUserId(req);
      const user = await userService.getProfile(userId);
      req.log.info({ userId, action: 'view_profile' }, 'user.profile_viewed');
      res.json({ success: true, data: { user } });
    }),

    updateProfile: asyncHandler<object, unknown, UpdateProfileBody>(
      async (req, res: UserResponse) => {
        const userId = currentUserId(req);
        const user = await userService.updateProfile(userId, req.body);
        req.log.info({ userId, action: 'update_profile' }, 'user.profile_updated');
        res.json({ success: true, data: { user } });
      },
    ),

    updatePreferences: asyncHandler<object, unknown, UpdatePreferencesBody>(
      async (req, res: UserResponse) => {
        const userId = currentUserId(req);
        const user = await userService.updatePreferences(userId, req.body);
        req.log.info({ userId, action: 'update_preferences' }, 'user.preferences_updated');
        res.json({ success: true, data: { user } });
      },
    ),

    getStats: asyncHandler(async (req, res: Response<ApiSuccess<{ stats: UserStats }>>) => {
      const userId = currentUserId(req);
      const stats = await userService.getStats(userId);
      req.log.info({ userId, action: 'view_stats' }, 'user.stats_viewed');
      res.json({ success: true, data: { stats } });
    }),

    changePassword: asyncHandler<object, unknown, ChangePasswordBody>(
      async (req, res: UserResponse) => {
        const userId = currentUserId(req);
        const { user, token } = await withPasswordCheck(req, 'change_password', () =>
          userService.changePassword(userId, req.body),
        );
        // The old token stopped working with the password: give this client a new one.
        setAuthCookie(res, token, cookie);
        req.log.info({ userId, action: 'change_password' }, 'user.password_changed');
        res.json({ success: true, data: { user } });
      },
    ),

    deleteAccount: asyncHandler<object, unknown, DeleteAccountBody>(
      async (req, res: Response<ApiSuccess<null>>) => {
        const userId = currentUserId(req);
        const deletedNotes = await withPasswordCheck(req, 'delete_account', () =>
          userService.deleteAccount(userId, req.body),
        );
        clearAuthCookie(res, cookie);
        req.log.info({ userId, deletedNotes, action: 'delete_account' }, 'user.deleted');
        res.json({ success: true, data: null });
      },
    ),
  };
}
