import type { RequestHandler } from 'express';
import type { ZodError, ZodType } from 'zod';
import type { ErrorDetail } from '../types/api';
import { BadRequestError } from '../utils/AppError';

type Location = 'params' | 'query' | 'body';

export interface ValidationSchemas {
  params?: ZodType;
  query?: ZodType;
  body?: ZodType;
}

const LOCATIONS: readonly Location[] = ['params', 'query', 'body'];

/** Converts zod issues into the API's error details (field path, location, message). */
export function zodIssuesToDetails(error: ZodError, location?: Location): ErrorDetail[] {
  return error.issues.map((issue) => ({
    field: issue.path.map(String).join('.'),
    ...(location ? { location } : {}),
    message: issue.message,
  }));
}

/**
 * Validates req.params, req.query and req.body against zod schemas. On success each part is
 * replaced with the parsed value (coerced numbers, defaults, unknown keys stripped); on failure
 * every problem from every part is reported in one 400 VALIDATION_ERROR.
 */
export function validate(schemas: ValidationSchemas): RequestHandler {
  return (req, _res, next) => {
    const details: ErrorDetail[] = [];
    const parsed: Partial<Record<Location, unknown>> = {};

    for (const location of LOCATIONS) {
      const schema = schemas[location];
      if (!schema) continue;

      const result = schema.safeParse(req[location]);
      if (result.success) {
        parsed[location] = result.data;
      } else {
        details.push(...zodIssuesToDetails(result.error, location));
      }
    }

    if (details.length > 0) {
      next(new BadRequestError('Request validation failed', 'VALIDATION_ERROR', details));
      return;
    }

    // Express 4 lets us replace these properties; the types are widened on purpose here.
    Object.assign(req, parsed);
    next();
  };
}
