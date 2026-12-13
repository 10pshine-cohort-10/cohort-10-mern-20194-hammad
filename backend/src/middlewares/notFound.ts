import type { RequestHandler } from 'express';
import { NotFoundError } from '../utils/AppError';

/** Catches requests no route matched and hands a 404 to the global errorHandler. */
export const notFound: RequestHandler = (req, _res, next) => {
  next(new NotFoundError(`Route ${req.method} ${req.originalUrl} not found`, 'ROUTE_NOT_FOUND'));
};
