import type { RequestHandler } from 'express';
import { NotFoundError } from '../utils/AppError';
import { stripQuery } from '../utils/url';

/**
 * Catches requests no route matched and hands a 404 to the global errorHandler.
 * The message names the path only: the error handler logs it, and a query string
 * could carry secrets such as ?token=...
 */
export const notFound: RequestHandler = (req, _res, next) => {
  next(
    new NotFoundError(
      `Route ${req.method} ${stripQuery(req.originalUrl)} not found`,
      'ROUTE_NOT_FOUND',
    ),
  );
};
