import { Router } from 'express';
import { createHealthController } from '../controllers/health.controller';
import { isDbConnected } from '../db/connect';

export function createHealthRouter(): Router {
  const router = Router();
  const controller = createHealthController({ isDbConnected });

  /**
   * @openapi
   * /health:
   *   get:
   *     tags: [Health]
   *     summary: Server and database status
   *     security: []
   *     responses:
   *       '200': { $ref: '#/components/responses/Health' }
   */
  router.get('/', controller.getHealth);

  return router;
}
