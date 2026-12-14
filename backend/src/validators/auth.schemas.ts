import { z } from 'zod';

/** bcrypt only uses the first 72 bytes of a password, so longer ones are refused. */
const MAX_PASSWORD_BYTES = 72;

const emailSchema = z
  .string({ error: 'Email is required' })
  .trim()
  .toLowerCase()
  .max(254, 'Email is too long')
  .pipe(z.email({ error: 'Enter a valid email address' }));

const newPasswordSchema = z
  .string({ error: 'Password is required' })
  .min(8, 'Password must be at least 8 characters')
  .refine((value) => Buffer.byteLength(value, 'utf8') <= MAX_PASSWORD_BYTES, {
    error: 'Password must be at most 72 characters',
  })
  .refine((value) => /\p{L}/u.test(value), { error: 'Password must contain a letter' })
  .refine((value) => /\d/.test(value), { error: 'Password must contain a number' });

export const registerBodySchema = z.object({
  name: z
    .string({ error: 'Name is required' })
    .trim()
    .min(2, 'Name must be at least 2 characters')
    .max(50, 'Name must be at most 50 characters'),
  email: emailSchema,
  password: newPasswordSchema,
});

export const loginBodySchema = z.object({
  email: emailSchema,
  // Rules for new passwords may change; at login only check it is present and bcrypt-sized.
  password: z
    .string({ error: 'Password is required' })
    .min(1, 'Password is required')
    .max(MAX_PASSWORD_BYTES * 4, 'Password is too long'),
});

export type RegisterBody = z.infer<typeof registerBodySchema>;
export type LoginBody = z.infer<typeof loginBodySchema>;
