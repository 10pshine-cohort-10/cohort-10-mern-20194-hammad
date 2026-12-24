import type { NextFunction, Request, RequestHandler, Response } from 'express';

type DefaultParams = Request['params'];
type DefaultQuery = Request['query'];

/**
 * Wraps an async route handler so a rejected promise is passed to next(err) and reaches the
 * global errorHandler (Express 4 does not do this by itself). Keeps the handler's generics,
 * so typed params/body/query flow through.
 */
export function asyncHandler<
  P = DefaultParams,
  ResBody = unknown,
  ReqBody = unknown,
  ReqQuery = DefaultQuery,
>(
  handler: (
    req: Request<P, ResBody, ReqBody, ReqQuery>,
    res: Response<ResBody>,
    next: NextFunction,
  ) => Promise<unknown>,
): RequestHandler<P, ResBody, ReqBody, ReqQuery> {
  return (req, res, next) => {
    // Promise.resolve().then() also catches a handler that throws before its first await.
    Promise.resolve()
      .then(() => handler(req, res, next))
      .catch(next);
  };
}
