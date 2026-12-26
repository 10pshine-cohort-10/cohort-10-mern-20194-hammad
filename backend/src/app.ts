import cookieParser from 'cookie-parser';
import cors from 'cors';
import express, { type Express } from 'express';
import { env } from './config/env';
import { createContainer, type Container } from './container';
import { errorHandler } from './middlewares/errorHandler';
import { notFound } from './middlewares/notFound';
import { requestLogger } from './middlewares/requestLogger';
import { securityHeaders } from './middlewares/securityHeaders';
import { createApiRouter } from './routes';
import { clientContext } from './utils/clientContext';

/** Builds the Express app without listening, so tests can drive it with supertest. */
export function createApp(container: Container = createContainer()): Express {
  const app = express();

  app.disable('x-powered-by');
  // Whose address req.ip is: the rate limiters count by it.
  app.set('trust proxy', env.TRUST_PROXY);

  // First, so every request (even one with a malformed body) is logged with a request id.
  app.use(requestLogger);
  app.use(securityHeaders);
  // Before the body parser, so error responses (e.g. malformed JSON) still carry CORS headers.
  app.use(
    cors({
      origin: env.CORS_ORIGINS,
      credentials: true,
      // The name of a downloaded file.
      exposedHeaders: ['Content-Disposition'],
    }),
  );
  // After CORS, so the browser can read a refusal; before any body is read.
  app.use(container.rateLimiters.api);
  app.use(express.json({ limit: '1mb' }));
  app.use(cookieParser());
  app.use(clientContext);

  app.use('/api', createApiRouter(container));

  // Anything no route handled becomes a 404; the global error handler must stay last.
  app.use(notFound);
  app.use(errorHandler);

  return app;
}
