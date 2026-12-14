import { randomUUID } from 'node:crypto';
import type { IncomingMessage, ServerResponse } from 'node:http';
import type { LevelWithSilent } from 'pino';
import { pinoHttp } from 'pino-http';
import { logger } from '../config/logger';
import { stripQuery } from '../utils/url';

export const REQUEST_ID_HEADER = 'X-Request-Id';

const HEALTH_PATH = '/api/health';

/** Requests that are not logged (health checks would flood the logs). Exact path only. */
export function shouldSkipLogging(req: IncomingMessage): boolean {
  const path = stripQuery(req.url);
  return path === HEALTH_PATH || path === `${HEALTH_PATH}/`;
}

/** 5xx and thrown errors -> error, 4xx -> warn, everything else -> info. */
export function levelForResponse(
  _req: IncomingMessage,
  res: ServerResponse,
  err?: Error,
): LevelWithSilent {
  if (err || res.statusCode >= 500) return 'error';
  if (res.statusCode >= 400) return 'warn';
  return 'info';
}

/** A fresh UUID per request, also returned to the client as X-Request-Id. */
export function generateRequestId(_req: IncomingMessage, res: ServerResponse): string {
  const id = randomUUID();
  res.setHeader(REQUEST_ID_HEADER, id);
  return id;
}

/**
 * Logs every HTTP request/response pair with method, url, status code and response time,
 * and attaches req.log (a child logger carrying the request id) for later middleware.
 */
export const requestLogger = pinoHttp({
  logger,
  genReqId: generateRequestId,
  customLogLevel: levelForResponse,
  autoLogging: { ignore: shouldSkipLogging },
  serializers: {
    req: (req: { id: string; method: string; url: string }) => ({
      id: req.id,
      method: req.method,
      url: stripQuery(req.url),
    }),
    res: (res: { statusCode: number }) => ({ statusCode: res.statusCode }),
  },
  customSuccessMessage: (req, res) => `${req.method} ${stripQuery(req.url)} ${res.statusCode}`,
  customErrorMessage: (req, res) => `${req.method} ${stripQuery(req.url)} ${res.statusCode} failed`,
});
