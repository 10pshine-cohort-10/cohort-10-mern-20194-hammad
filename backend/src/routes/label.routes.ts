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

  router.get('/', controller.list);
  router.post('/', validate({ body: labelBodySchema }), controller.create);
  router.patch(
    '/:id',
    validate({ params: idParamsSchema, body: labelBodySchema }),
    controller.rename,
  );
  router.delete('/:id', validate({ params: idParamsSchema }), controller.remove);

  return router;
}
