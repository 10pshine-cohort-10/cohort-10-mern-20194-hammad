import { z } from 'zod';
import { existingPasswordSchema, nameSchema, newPasswordSchema } from './auth.schemas';

export const updateProfileBodySchema = z.object({ name: nameSchema });

export const changePasswordBodySchema = z
  .object({
    currentPassword: existingPasswordSchema,
    newPassword: newPasswordSchema,
  })
  .refine((body) => body.newPassword !== body.currentPassword, {
    path: ['newPassword'],
    error: 'New password must be different from the current one',
  });

export const deleteAccountBodySchema = z.object({ password: existingPasswordSchema });

export type UpdateProfileBody = z.infer<typeof updateProfileBodySchema>;
export type ChangePasswordBody = z.infer<typeof changePasswordBodySchema>;
export type DeleteAccountBody = z.infer<typeof deleteAccountBodySchema>;
