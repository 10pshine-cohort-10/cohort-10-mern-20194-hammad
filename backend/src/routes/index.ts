import { Router } from 'express';
import { createContainer } from '../container';
import { createAuthRouter } from './auth.routes';
import { createHealthRouter } from './health.routes';

/** Mounts every feature router; app.ts serves this under /api. */
export function createApiRouter(): Router {
  const router = Router();
  const { authController, requireAuth } = createContainer();

  router.use('/health', createHealthRouter());
  router.use('/auth', createAuthRouter({ controller: authController, requireAuth }));

  return router;
}
