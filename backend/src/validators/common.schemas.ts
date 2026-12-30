import { z } from 'zod';

/** A MongoDB ObjectId as a 24-character hex string. */
export const objectIdSchema = z.string().regex(/^[a-f\d]{24}$/i, 'Must be a valid id');

/** Route params of the form /:id. */
export const idParamsSchema = z.object({ id: objectIdSchema });
export type IdParams = z.infer<typeof idParamsSchema>;

export const MAX_PAGE_LIMIT = 100;

/** ?page=&limit= with sensible defaults; query strings are coerced to numbers. */
export const paginationQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(MAX_PAGE_LIMIT).default(20),
});
export type PaginationQuery = z.infer<typeof paginationQuerySchema>;
