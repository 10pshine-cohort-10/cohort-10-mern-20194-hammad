import { Router, type RequestHandler } from 'express';
import type { AuthController } from '../controllers/auth.controller';
import { validate } from '../middlewares/validate';
import { loginBodySchema, registerBodySchema } from '../validators/auth.schemas';

export interface AuthRouterDeps {
  controller: AuthController;
  requireAuth: RequestHandler;
}

export function createAuthRouter({ controller, requireAuth }: AuthRouterDeps): Router {
  const router = Router();

  router.post('/register', validate({ body: registerBodySchema }), controller.register);
  router.post('/login', validate({ body: loginBodySchema }), controller.login);
  router.post('/logout', requireAuth, controller.logout);
  router.get('/me', requireAuth, controller.me);

  return router;
}
