import type { ErrorRequestHandler } from 'express';
import mongoose from 'mongoose';
import { ZodError } from 'zod';
import { env } from '../config/env';
import { logger } from '../config/logger';
import type { ApiErrorBody, ErrorDetail } from '../types/api';
import { AppError } from '../utils/AppError';
import { zodIssuesToDetails } from './validate';

export interface NormalizedError {
  statusCode: number;
  code: string;
  message: string;
  details: ErrorDetail[];
  /** false for unexpected errors whose message must not reach clients in production. */
  expose: boolean;
}

interface DuplicateKeyError {
  code: 11000;
  keyValue?: Record<string, unknown>;
  keyPattern?: Record<string, unknown>;
}

/** Errors created by Express's body parser (http-errors shape). */
interface BodyParserError extends Error {
  type: string;
  status: number;
}

function isDuplicateKeyError(err: unknown): err is DuplicateKeyError {
  return typeof err === 'object' && err !== null && (err as { code?: unknown }).code === 11000;
}

function isBodyParserError(err: unknown): err is BodyParserError {
  return (
    err instanceof Error &&
    typeof (err as Partial<BodyParserError>).type === 'string' &&
    typeof (err as Partial<BodyParserError>).status === 'number'
  );
}

/** Maps any thrown value to a status code, error code, message and details. */
export function normalizeError(err: unknown): NormalizedError {
  if (err instanceof AppError) {
    const { statusCode, code, message, details } = err;
    return { statusCode, code, message, details, expose: true };
  }

  if (err instanceof ZodError) {
    return {
      statusCode: 400,
      code: 'VALIDATION_ERROR',
      message: 'Request validation failed',
      details: zodIssuesToDetails(err),
      expose: true,
    };
  }

  if (err instanceof mongoose.Error.ValidationError) {
    return {
      statusCode: 400,
      code: 'VALIDATION_ERROR',
      message: 'Validation failed',
      details: Object.values(err.errors).map((e) => ({ field: e.path, message: e.message })),
      expose: true,
    };
  }

  if (err instanceof mongoose.Error.CastError) {
    return {
      statusCode: 400,
      code: 'INVALID_ID',
      message: `Invalid value for ${err.path}`,
      details: [{ field: err.path, message: `Must be a valid ${err.kind}` }],
      expose: true,
    };
  }

  if (isDuplicateKeyError(err)) {
    // Report the field name only, never the value (it may be personal data such as an email).
    const field = Object.keys(err.keyValue ?? err.keyPattern ?? {})[0] ?? 'value';
    return {
      statusCode: 409,
      code: 'DUPLICATE_KEY',
      message: `${field} already exists`,
      details: [{ field, message: `${field} already exists` }],
      expose: true,
    };
  }

  if (isBodyParserError(err) && err.type === 'entity.parse.failed') {
    return {
      statusCode: 400,
      code: 'INVALID_JSON',
      message: 'Request body is not valid JSON',
      details: [],
      expose: true,
    };
  }

  if (isBodyParserError(err) && err.type === 'entity.too.large') {
    return {
      statusCode: 413,
      code: 'PAYLOAD_TOO_LARGE',
      message: 'Request body is too large',
      details: [],
      expose: true,
    };
  }

  // e.g. "Content-Type: application/json; charset=iso-8859-1" or "Content-Encoding: br".
  if (
    isBodyParserError(err) &&
    (err.type === 'charset.unsupported' || err.type === 'encoding.unsupported')
  ) {
    return {
      statusCode: 415,
      code: 'UNSUPPORTED_MEDIA_TYPE',
      message: 'Request body must be UTF-8 JSON (gzip, deflate or no compression)',
      details: [],
      expose: true,
    };
  }

  return {
    statusCode: 500,
    code: 'INTERNAL_ERROR',
    message: err instanceof Error ? err.message : 'Internal server error',
    details: [],
    expose: false,
  };
}

export interface ErrorHandlerOptions {
  isProduction: boolean;
}

/**
 * The global exception handler (registered last in app.ts). Every error from every route ends
 * here: it is logged through the request's pino logger (warn for 4xx, error with stack for 5xx)
 * and answered with the standard error body including the request id.
 */
export function createErrorHandler({ isProduction }: ErrorHandlerOptions): ErrorRequestHandler {
  return (err: unknown, req, res, next) => {
    // Too late to send an error body; let Express close the connection.
    if (res.headersSent) {
      next(err);
      return;
    }

    const normalized = normalizeError(err);
    const { statusCode, code, details } = normalized;
    const requestId = typeof req.id === 'string' ? req.id : undefined;
    const log = req.log ?? logger;

    if (statusCode >= 500) {
      log.error({ err, code, statusCode }, 'request.error');
    } else {
      log.warn({ code, statusCode, message: normalized.message, details }, 'request.rejected');
    }

    const hideInternals = isProduction && !normalized.expose;
    const body: ApiErrorBody = {
      success: false,
      error: {
        code,
        message: hideInternals ? 'Internal server error' : normalized.message,
        details,
        ...(!isProduction && statusCode >= 500 && err instanceof Error && err.stack
          ? { stack: err.stack }
          : {}),
      },
      ...(requestId ? { requestId } : {}),
    };

    res.status(statusCode).json(body);
  };
}

export const errorHandler = createErrorHandler({ isProduction: env.NODE_ENV === 'production' });
