import { Router, type RequestHandler } from 'express';
import type { UserController } from '../controllers/user.controller';
import { validate } from '../middlewares/validate';
import {
  changePasswordBodySchema,
  deleteAccountBodySchema,
  updatePreferencesBodySchema,
  updateProfileBodySchema,
} from '../validators/user.schemas';

export interface UserRouterDeps {
  controller: UserController;
  requireAuth: RequestHandler;
}

/** The logged-in user's own account. There are no routes for other users. */
export function createUserRouter({ controller, requireAuth }: UserRouterDeps): Router {
  const router = Router();
  router.use(requireAuth);

  router.get('/me', controller.getProfile);
  router.patch('/me', validate({ body: updateProfileBodySchema }), controller.updateProfile);
  router.delete('/me', validate({ body: deleteAccountBodySchema }), controller.deleteAccount);
  router.get('/me/stats', controller.getStats);
  router.patch(
    '/me/preferences',
    validate({ body: updatePreferencesBodySchema }),
    controller.updatePreferences,
  );
  router.patch(
    '/me/password',
    validate({ body: changePasswordBodySchema }),
    controller.changePassword,
  );

  return router;
}
