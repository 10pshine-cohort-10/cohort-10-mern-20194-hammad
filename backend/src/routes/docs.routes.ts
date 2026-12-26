import { Router } from 'express';
import swaggerUi from 'swagger-ui-express';
import { openApiDocument } from '../config/swagger';

/** /docs (Swagger UI) and /docs.json (the OpenAPI document it shows). */
export function createDocsRouter(): Router {
  const router = Router();

  router.get('/docs.json', (_req, res) => {
    res.json(openApiDocument());
  });
  router.use(
    '/docs',
    swaggerUi.serve,
    swaggerUi.setup(undefined, {
      customSiteTitle: 'Inkwell API',
      swaggerOptions: { url: '/api/docs.json', displayRequestDuration: true },
    }),
  );

  return router;
}
