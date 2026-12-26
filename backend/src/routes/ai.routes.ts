import { Router, type RequestHandler } from 'express';
import type { AiController } from '../controllers/ai.controller';
import { validate } from '../middlewares/validate';
import {
  assistantBodySchema,
  grammarBodySchema,
  tagsBodySchema,
  titleBodySchema,
} from '../validators/ai.schemas';

export interface AiRouterDeps {
  controller: AiController;
  requireAuth: RequestHandler;
  /** Runs after requireAuth: it counts per user. */
  rateLimiter: RequestHandler;
}

/** Writing help, which only suggests, and the assistant, which can change the user's notes. */
export function createAiRouter({ controller, requireAuth, rateLimiter }: AiRouterDeps): Router {
  const router = Router();
  router.use(requireAuth, rateLimiter);

  router.post('/title', validate({ body: titleBodySchema }), controller.title);
  router.post('/grammar', validate({ body: grammarBodySchema }), controller.grammar);
  router.post('/tags', validate({ body: tagsBodySchema }), controller.tags);
  router.post('/assistant', validate({ body: assistantBodySchema }), controller.assistant);

  return router;
}
