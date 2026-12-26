import { z } from 'zod';
import { THEMES, VIEW_MODES } from '../models/user.model';
import { existingPasswordSchema, nameSchema, newPasswordSchema } from './auth.schemas';

export const updateProfileBodySchema = z.object({ name: nameSchema });

/** Either preference, or both: the ones left out stay as they are. */
export const updatePreferencesBodySchema = z
  .object({ theme: z.enum(THEMES).optional(), viewMode: z.enum(VIEW_MODES).optional() })
  .refine((body) => body.theme !== undefined || body.viewMode !== undefined, {
    error: 'Send a theme or a viewMode',
  });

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
export type UpdatePreferencesBody = z.infer<typeof updatePreferencesBodySchema>;
export type ChangePasswordBody = z.infer<typeof changePasswordBodySchema>;
export type DeleteAccountBody = z.infer<typeof deleteAccountBodySchema>;
