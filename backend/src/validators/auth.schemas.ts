import { z } from 'zod';

/** bcrypt only uses the first 72 bytes of a password, so longer ones are refused. */
const MAX_PASSWORD_BYTES = 72;

const emailSchema = z
  .string({ error: 'Email is required' })
  .trim()
  .toLowerCase()
  .max(254, 'Email is too long')
  .pipe(z.email({ error: 'Enter a valid email address' }));

export const nameSchema = z
  .string({ error: 'Name is required' })
  .trim()
  .min(2, 'Name must be at least 2 characters')
  .max(50, 'Name must be at most 50 characters');

export const newPasswordSchema = z
  .string({ error: 'Password is required' })
  .min(8, 'Password must be at least 8 characters')
  .refine((value) => Buffer.byteLength(value, 'utf8') <= MAX_PASSWORD_BYTES, {
    error: 'Password must be at most 72 characters',
  })
  .refine((value) => /\p{L}/u.test(value), { error: 'Password must contain a letter' })
  .refine((value) => /\d/.test(value), { error: 'Password must contain a number' });

/** Rules for new passwords may change; an existing one is only checked to be present and sane. */
export const existingPasswordSchema = z
  .string({ error: 'Password is required' })
  .min(1, 'Password is required')
  .max(MAX_PASSWORD_BYTES * 4, 'Password is too long');

export const registerBodySchema = z.object({
  name: nameSchema,
  email: emailSchema,
  password: newPasswordSchema,
});

export const loginBodySchema = z.object({
  email: emailSchema,
  password: existingPasswordSchema,
});

/** Only checked to be a sane string here: anything malformed answers like an unknown token. */
const linkTokenSchema = z
  .string({ error: 'The link has no token' })
  .max(200, 'The token is too long');

export const verifyEmailQuerySchema = z.object({ token: linkTokenSchema });
export const forgotPasswordBodySchema = z.object({ email: emailSchema });
export const resetPasswordBodySchema = z.object({
  token: linkTokenSchema,
  password: newPasswordSchema,
});

export type VerifyEmailQuery = z.infer<typeof verifyEmailQuerySchema>;
export type ForgotPasswordBody = z.infer<typeof forgotPasswordBodySchema>;
export type ResetPasswordBody = z.infer<typeof resetPasswordBodySchema>;
export type RegisterBody = z.infer<typeof registerBodySchema>;
export type LoginBody = z.infer<typeof loginBodySchema>;
