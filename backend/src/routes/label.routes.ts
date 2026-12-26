import { Router, type RequestHandler } from 'express';
import type { LabelController } from '../controllers/label.controller';
import { validate } from '../middlewares/validate';
import { idParamsSchema } from '../validators/common.schemas';
import { labelBodySchema } from '../validators/label.schemas';

export interface LabelRouterDeps {
  controller: LabelController;
  requireAuth: RequestHandler;
}

/** The logged-in user's labels. A note's labels are set with PUT /api/notes/:id/labels. */
export function createLabelRouter({ controller, requireAuth }: LabelRouterDeps): Router {
  const router = Router();
  router.use(requireAuth);

  /**
   * @openapi
   * /labels:
   *   get:
   *     tags: [Labels]
   *     summary: All your labels
   *     responses:
   *       '200': { $ref: '#/components/responses/Labels' }
   *       '401': { $ref: '#/components/responses/Unauthorized' }
   *       '429': { $ref: '#/components/responses/TooManyRequests' }
   */
  router.get('/', controller.list);

  /**
   * @openapi
   * /labels:
   *   post:
   *     tags: [Labels]
   *     summary: Create a label
   *     requestBody:
   *       required: true
   *       content:
   *         application/json:
   *           schema: { $ref: '#/components/schemas/LabelBody' }
   *           example: { name: Work }
   *     responses:
   *       '201': { $ref: '#/components/responses/Label' }
   *       '400': { $ref: '#/components/responses/Invalid' }
   *       '401': { $ref: '#/components/responses/Unauthorized' }
   *       '409': { $ref: '#/components/responses/LabelExistsOrLimit' }
   *       '429': { $ref: '#/components/responses/TooManyRequests' }
   */
  router.post('/', validate({ body: labelBodySchema }), controller.create);

  /**
   * @openapi
   * /labels/{id}:
   *   patch:
   *     tags: [Labels]
   *     summary: Rename a label
   *     parameters:
   *       - $ref: '#/components/parameters/id'
   *     requestBody:
   *       required: true
   *       content:
   *         application/json:
   *           schema: { $ref: '#/components/schemas/LabelBody' }
   *           example: { name: Office }
   *     responses:
   *       '200': { $ref: '#/components/responses/Label' }
   *       '400': { $ref: '#/components/responses/Invalid' }
   *       '401': { $ref: '#/components/responses/Unauthorized' }
   *       '404': { $ref: '#/components/responses/LabelNotFound' }
   *       '409': { $ref: '#/components/responses/LabelExists' }
   *       '429': { $ref: '#/components/responses/TooManyRequests' }
   */
  router.patch(
    '/:id',
    validate({ params: idParamsSchema, body: labelBodySchema }),
    controller.rename,
  );

  /**
   * @openapi
   * /labels/{id}:
   *   delete:
   *     tags: [Labels]
   *     summary: Delete a label and take it off your notes
   *     parameters:
   *       - $ref: '#/components/parameters/id'
   *     responses:
   *       '200': { $ref: '#/components/responses/LabelDeleted' }
   *       '400': { $ref: '#/components/responses/Invalid' }
   *       '401': { $ref: '#/components/responses/Unauthorized' }
   *       '404': { $ref: '#/components/responses/LabelNotFound' }
   *       '429': { $ref: '#/components/responses/TooManyRequests' }
   */
  router.delete('/:id', validate({ params: idParamsSchema }), controller.remove);

  return router;
}
