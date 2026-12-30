import { Router } from 'express';
import { createHealthController } from '../controllers/health.controller';
import { isDbConnected } from '../db/connect';

export function createHealthRouter(): Router {
  const router = Router();
  const controller = createHealthController({ isDbConnected });

  router.get('/', controller.getHealth);

  return router;
}
