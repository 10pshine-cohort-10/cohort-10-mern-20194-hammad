import { Router, type RequestHandler } from 'express';
import type { UploadController } from '../controllers/upload.controller';
import type { UserController } from '../controllers/user.controller';
import { uploadAvatar } from '../middlewares/uploadFile';
import { validate } from '../middlewares/validate';
import {
  changePasswordBodySchema,
  deleteAccountBodySchema,
  updatePreferencesBodySchema,
  updateProfileBodySchema,
} from '../validators/user.schemas';

export interface UserRouterDeps {
  controller: UserController;
  uploadController: UploadController;
  requireAuth: RequestHandler;
}

/** The logged-in user's own account. There are no routes for other users. */
export function createUserRouter({
  controller,
  uploadController,
  requireAuth,
}: UserRouterDeps): Router {
  const router = Router();
  router.use(requireAuth);

  /**
   * @openapi
   * /users/me:
   *   get:
   *     tags: [Profile]
   *     summary: Your profile
   *     responses:
   *       '200': { $ref: '#/components/responses/User' }
   *       '401': { $ref: '#/components/responses/Unauthorized' }
   *       '429': { $ref: '#/components/responses/TooManyRequests' }
   */
  router.get('/me', controller.getProfile);

  /**
   * @openapi
   * /users/me:
   *   patch:
   *     tags: [Profile]
   *     summary: Change your name
   *     requestBody:
   *       required: true
   *       content:
   *         application/json:
   *           schema: { $ref: '#/components/schemas/UpdateProfileBody' }
   *     responses:
   *       '200': { $ref: '#/components/responses/User' }
   *       '400': { $ref: '#/components/responses/Invalid' }
   *       '401': { $ref: '#/components/responses/Unauthorized' }
   *       '429': { $ref: '#/components/responses/TooManyRequests' }
   */
  router.patch('/me', validate({ body: updateProfileBodySchema }), controller.updateProfile);

  /**
   * @openapi
   * /users/me:
   *   delete:
   *     tags: [Profile]
   *     summary: Delete your account and all your notes
   *     description: >-
   *       This cannot be undone.
   *     requestBody:
   *       required: true
   *       content:
   *         application/json:
   *           schema: { $ref: '#/components/schemas/DeleteAccountBody' }
   *     responses:
   *       '200': { $ref: '#/components/responses/Done' }
   *       '400': { $ref: '#/components/responses/InvalidPassword' }
   *       '401': { $ref: '#/components/responses/Unauthorized' }
   *       '429': { $ref: '#/components/responses/TooManyRequests' }
   */
  router.delete('/me', validate({ body: deleteAccountBodySchema }), controller.deleteAccount);

  /**
   * @openapi
   * /users/me/stats:
   *   get:
   *     tags: [Profile]
   *     summary: How many notes and labels you have
   *     responses:
   *       '200': { $ref: '#/components/responses/Stats' }
   *       '401': { $ref: '#/components/responses/Unauthorized' }
   *       '429': { $ref: '#/components/responses/TooManyRequests' }
   */
  router.get('/me/stats', controller.getStats);

  /**
   * @openapi
   * /users/me/preferences:
   *   patch:
   *     tags: [Profile]
   *     summary: Change the theme or the view
   *     requestBody:
   *       required: true
   *       content:
   *         application/json:
   *           schema: { $ref: '#/components/schemas/UpdatePreferencesBody' }
   *           example: { theme: dark }
   *     responses:
   *       '200': { $ref: '#/components/responses/User' }
   *       '400': { $ref: '#/components/responses/Invalid' }
   *       '401': { $ref: '#/components/responses/Unauthorized' }
   *       '429': { $ref: '#/components/responses/TooManyRequests' }
   */
  router.patch(
    '/me/preferences',
    validate({ body: updatePreferencesBodySchema }),
    controller.updatePreferences,
  );

  /**
   * @openapi
   * /users/me/password:
   *   patch:
   *     tags: [Profile]
   *     summary: Change your password
   *     description: >-
   *       Ends your other sessions and renews this one.
   *     requestBody:
   *       required: true
   *       content:
   *         application/json:
   *           schema: { $ref: '#/components/schemas/ChangePasswordBody' }
   *     responses:
   *       '200': { $ref: '#/components/responses/User' }
   *       '400': { $ref: '#/components/responses/InvalidPassword' }
   *       '401': { $ref: '#/components/responses/Unauthorized' }
   *       '429': { $ref: '#/components/responses/TooManyRequests' }
   */
  router.patch(
    '/me/password',
    validate({ body: changePasswordBodySchema }),
    controller.changePassword,
  );

  /**
   * @openapi
   * /users/me/avatar:
   *   post:
   *     tags: [Profile]
   *     summary: Set your profile picture
   *     description: >-
   *       JPG, PNG, WebP or GIF up to 5 MB; cropped to a square.
   *     requestBody:
   *       required: true
   *       content:
   *         multipart/form-data:
   *           schema:
   *             type: object
   *             required: [file]
   *             properties:
   *               file: { type: string, format: binary }
   *     responses:
   *       '200': { $ref: '#/components/responses/User' }
   *       '400': { $ref: '#/components/responses/InvalidFile' }
   *       '401': { $ref: '#/components/responses/Unauthorized' }
   *       '413': { $ref: '#/components/responses/FileTooLarge' }
   *       '429': { $ref: '#/components/responses/TooManyRequests' }
   *       '502': { $ref: '#/components/responses/UploadFailed' }
   *       '503': { $ref: '#/components/responses/UploadsUnavailable' }
   */
  router.post('/me/avatar', uploadAvatar, uploadController.setAvatar);

  /**
   * @openapi
   * /users/me/avatar:
   *   delete:
   *     tags: [Profile]
   *     summary: Remove your profile picture
   *     responses:
   *       '200': { $ref: '#/components/responses/User' }
   *       '401': { $ref: '#/components/responses/Unauthorized' }
   *       '429': { $ref: '#/components/responses/TooManyRequests' }
   */
  router.delete('/me/avatar', uploadController.removeAvatar);

  return router;
}
