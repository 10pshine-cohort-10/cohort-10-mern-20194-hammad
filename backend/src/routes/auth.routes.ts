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
  /** For the requests that could guess a password or flood someone with email. */
  rateLimiter: RequestHandler;
}

export function createAuthRouter({ controller, requireAuth, rateLimiter }: AuthRouterDeps): Router {
  const router = Router();

  /**
   * @openapi
   * /auth/register:
   *   post:
   *     tags: [Auth]
   *     summary: Create an account and start a session
   *     description: >-
   *       Sets the session cookie and emails a link to confirm the address.
   *     security: []
   *     requestBody:
   *       required: true
   *       content:
   *         application/json:
   *           schema: { $ref: '#/components/schemas/RegisterBody' }
   *           example: { name: Ada Lovelace, email: ada@example.com, password: notes4ever }
   *     responses:
   *       '201': { $ref: '#/components/responses/User' }
   *       '400': { $ref: '#/components/responses/Invalid' }
   *       '409': { $ref: '#/components/responses/EmailTaken' }
   *       '429': { $ref: '#/components/responses/TooManyRequests' }
   */
  router.post(
    '/register',
    rateLimiter,
    validate({ body: registerBodySchema }),
    controller.register,
  );

  /**
   * @openapi
   * /auth/login:
   *   post:
   *     tags: [Auth]
   *     summary: Log in and start a session
   *     description: >-
   *       Sets the session cookie.
   *     security: []
   *     requestBody:
   *       required: true
   *       content:
   *         application/json:
   *           schema: { $ref: '#/components/schemas/LoginBody' }
   *           example: { email: demo@inkwell.dev, password: Demo1234 }
   *     responses:
   *       '200': { $ref: '#/components/responses/User' }
   *       '400': { $ref: '#/components/responses/Invalid' }
   *       '401': { $ref: '#/components/responses/WrongLogin' }
   *       '429': { $ref: '#/components/responses/TooManyRequests' }
   */
  router.post('/login', rateLimiter, validate({ body: loginBodySchema }), controller.login);

  /**
   * @openapi
   * /auth/logout:
   *   post:
   *     tags: [Auth]
   *     summary: End the session
   *     responses:
   *       '200': { $ref: '#/components/responses/Done' }
   *       '401': { $ref: '#/components/responses/Unauthorized' }
   *       '429': { $ref: '#/components/responses/TooManyRequests' }
   */
  router.post('/logout', requireAuth, controller.logout);

  /**
   * @openapi
   * /auth/me:
   *   get:
   *     tags: [Auth]
   *     summary: The logged-in user
   *     responses:
   *       '200': { $ref: '#/components/responses/User' }
   *       '401': { $ref: '#/components/responses/Unauthorized' }
   *       '429': { $ref: '#/components/responses/TooManyRequests' }
   */
  router.get('/me', requireAuth, controller.me);

  /**
   * @openapi
   * /auth/verify-email:
   *   get:
   *     tags: [Auth]
   *     summary: Confirm an email address
   *     description: >-
   *       The link works once, for 24 hours.
   *     security: []
   *     parameters:
   *       - $ref: '#/components/parameters/token'
   *     responses:
   *       '200': { $ref: '#/components/responses/Done' }
   *       '400': { $ref: '#/components/responses/InvalidLink' }
   *       '429': { $ref: '#/components/responses/TooManyRequests' }
   */
  router.get('/verify-email', validate({ query: verifyEmailQuerySchema }), controller.verifyEmail);

  /**
   * @openapi
   * /auth/resend-verification:
   *   post:
   *     tags: [Auth]
   *     summary: Email a new link to confirm the address
   *     responses:
   *       '200': { $ref: '#/components/responses/Done' }
   *       '401': { $ref: '#/components/responses/Unauthorized' }
   *       '409': { $ref: '#/components/responses/EmailAlreadyVerified' }
   *       '429': { $ref: '#/components/responses/EmailSentRecently' }
   *       '502': { $ref: '#/components/responses/EmailNotSent' }
   *       '503': { $ref: '#/components/responses/EmailUnavailable' }
   */
  router.post('/resend-verification', requireAuth, controller.resendVerification);

  /**
   * @openapi
   * /auth/forgot-password:
   *   post:
   *     tags: [Auth]
   *     summary: Email a link to choose a new password
   *     description: >-
   *       The answer is the same whether or not the address has an account.
   *     security: []
   *     requestBody:
   *       required: true
   *       content:
   *         application/json:
   *           schema: { $ref: '#/components/schemas/ForgotPasswordBody' }
   *     responses:
   *       '200': { $ref: '#/components/responses/Done' }
   *       '400': { $ref: '#/components/responses/Invalid' }
   *       '429': { $ref: '#/components/responses/TooManyRequests' }
   *       '503': { $ref: '#/components/responses/EmailUnavailable' }
   */
  router.post(
    '/forgot-password',
    rateLimiter,
    validate({ body: forgotPasswordBodySchema }),
    controller.forgotPassword,
  );

  /**
   * @openapi
   * /auth/reset-password:
   *   post:
   *     tags: [Auth]
   *     summary: Choose a new password with an emailed link
   *     description: >-
   *       The link works once, for 30 minutes. Ends all sessions; it does not log in.
   *     security: []
   *     requestBody:
   *       required: true
   *       content:
   *         application/json:
   *           schema: { $ref: '#/components/schemas/ResetPasswordBody' }
   *     responses:
   *       '200': { $ref: '#/components/responses/Done' }
   *       '400': { $ref: '#/components/responses/InvalidLink' }
   *       '429': { $ref: '#/components/responses/TooManyRequests' }
   */
  router.post(
    '/reset-password',
    rateLimiter,
    validate({ body: resetPasswordBodySchema }),
    controller.resetPassword,
  );

  return router;
}
