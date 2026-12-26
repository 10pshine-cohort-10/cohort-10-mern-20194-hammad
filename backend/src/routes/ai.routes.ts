import { Router, type RequestHandler } from 'express';
import type { AiController } from '../controllers/ai.controller';
import { validate } from '../middlewares/validate';
import { grammarBodySchema, tagsBodySchema, titleBodySchema } from '../validators/ai.schemas';

export interface AiRouterDeps {
  controller: AiController;
  requireAuth: RequestHandler;
}

/** Writing help. These only suggest: nothing is saved until the user accepts it. */
export function createAiRouter({ controller, requireAuth }: AiRouterDeps): Router {
  const router = Router();
  router.use(requireAuth);

  router.post('/title', validate({ body: titleBodySchema }), controller.title);
  router.post('/grammar', validate({ body: grammarBodySchema }), controller.grammar);
  router.post('/tags', validate({ body: tagsBodySchema }), controller.tags);

  return router;
}
