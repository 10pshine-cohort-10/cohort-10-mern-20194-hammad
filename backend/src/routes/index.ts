import { Router } from 'express';
import type { Container } from '../container';
import { createAiRouter } from './ai.routes';
import { createAuthRouter } from './auth.routes';
import { createDocsRouter } from './docs.routes';
import { createHealthRouter } from './health.routes';
import { createLabelRouter } from './label.routes';
import { createNoteRouter } from './note.routes';
import { createUserRouter } from './user.routes';

/** Mounts every feature router; app.ts serves this under /api. */
export function createApiRouter(container: Container): Router {
  const router = Router();
  const {
    authController,
    noteController,
    transferController,
    uploadController,
    labelController,
    userController,
    aiController,
    rateLimiters,
    requireAuth,
  } = container;

  if (container.docs) router.use(createDocsRouter());
  router.use('/health', createHealthRouter());
  router.use(
    '/auth',
    createAuthRouter({ controller: authController, requireAuth, rateLimiter: rateLimiters.auth }),
  );
  router.use(
    '/notes',
    createNoteRouter({
      controller: noteController,
      transferController,
      uploadController,
      requireAuth,
    }),
  );
  router.use('/labels', createLabelRouter({ controller: labelController, requireAuth }));
  router.use(
    '/users',
    createUserRouter({ controller: userController, uploadController, requireAuth }),
  );
  router.use(
    '/ai',
    createAiRouter({ controller: aiController, requireAuth, rateLimiter: rateLimiters.ai }),
  );

  return router;
}
