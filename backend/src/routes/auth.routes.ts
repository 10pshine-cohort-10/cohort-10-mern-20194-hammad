import { Router, type RequestHandler } from 'express';
import type { AuthController } from '../controllers/auth.controller';
import { validate } from '../middlewares/validate';
import {
  forgotPasswordBodySchema,
  loginBodySchema,
  registerBodySchema,
  resetPasswordBodySchema,
  verifyEmailQuerySchema,
} from '../validators/auth.schemas';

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
  router.get('/verify-email', validate({ query: verifyEmailQuerySchema }), controller.verifyEmail);
  router.post('/resend-verification', requireAuth, controller.resendVerification);

  router.post(
    '/forgot-password',
    validate({ body: forgotPasswordBodySchema }),
    controller.forgotPassword,
  );
  router.post(
    '/reset-password',
    validate({ body: resetPasswordBodySchema }),
    controller.resetPassword,
  );

  return router;
}
