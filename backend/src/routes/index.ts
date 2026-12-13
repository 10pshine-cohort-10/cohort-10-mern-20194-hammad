import { Router } from 'express';
import { createHealthRouter } from './health.routes';

/** Mounts every feature router; app.ts serves this under /api. */
export function createApiRouter(): Router {
  const router = Router();

  router.use('/health', createHealthRouter());

  return router;
}
