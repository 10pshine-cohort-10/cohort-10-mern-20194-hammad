import type { ErrorDetail } from '../types/api';

/**
 * An expected, client-facing error. Throw a subclass from any layer; the global
 * errorHandler turns it into { success: false, error: { code, message, details } }.
 */
export class AppError extends Error {
  readonly statusCode: number;
  readonly code: string;
  readonly details: ErrorDetail[];

  constructor(
    message: string,
    statusCode = 500,
    code = 'INTERNAL_ERROR',
    details: ErrorDetail[] = [],
  ) {
    super(message);
    this.name = new.target.name;
    this.statusCode = statusCode;
    this.code = code;
    this.details = details;
  }
}

export class BadRequestError extends AppError {
  constructor(message = 'Bad request', code = 'BAD_REQUEST', details: ErrorDetail[] = []) {
    super(message, 400, code, details);
  }
}

export class UnauthorizedError extends AppError {
  constructor(
    message = 'Authentication required',
    code = 'UNAUTHORIZED',
    details: ErrorDetail[] = [],
  ) {
    super(message, 401, code, details);
  }
}

export class ForbiddenError extends AppError {
  constructor(
    message = 'You do not have access to this resource',
    code = 'FORBIDDEN',
    details: ErrorDetail[] = [],
  ) {
    super(message, 403, code, details);
  }
}

export class NotFoundError extends AppError {
  constructor(message = 'Resource not found', code = 'NOT_FOUND', details: ErrorDetail[] = []) {
    super(message, 404, code, details);
  }
}

export class ConflictError extends AppError {
  constructor(message = 'Conflict', code = 'CONFLICT', details: ErrorDetail[] = []) {
    super(message, 409, code, details);
  }
}

export class TooManyRequestsError extends AppError {
  constructor(
    message = 'Too many requests, please try again later',
    code = 'TOO_MANY_REQUESTS',
    details: ErrorDetail[] = [],
  ) {
    super(message, 429, code, details);
  }
}
