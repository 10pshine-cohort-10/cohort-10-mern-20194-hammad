// Client-side checks that mirror backend/src/validators/auth.schemas.ts, so most mistakes
// are caught before a request. The server stays the source of truth.

import type { ApiErrorDetail } from '../types/models';

export type FieldErrors<Field extends string> = Partial<Record<Field, string>>;

export type LoginField = 'email' | 'password';
export type SignupField = 'name' | 'email' | 'password';
export type PasswordChangeField = 'currentPassword' | 'newPassword' | 'confirmPassword';
export type PasswordResetField = 'password' | 'confirmPassword';
export type DeleteAccountField = 'email' | 'password';

/** The domain parts exclude dots, so there is only one way to match (no slow backtracking). */
const EMAIL_PATTERN = /^[^\s@]+@[^\s@.]+(?:\.[^\s@.]+)+$/;
/** bcrypt only uses 72 bytes of a password. */
const MAX_PASSWORD_BYTES = 72;

export function validateEmail(email: string): string | undefined {
  const value = email.trim();
  if (!value) return 'Email is required';
  if (value.length > 254) return 'Email is too long';
  if (!EMAIL_PATTERN.test(value)) return 'Enter a valid email address';
  return undefined;
}

export function validateNewPassword(password: string): string | undefined {
  if (!password) return 'Password is required';
  if (password.length < 8) return 'Password must be at least 8 characters';
  if (new TextEncoder().encode(password).length > MAX_PASSWORD_BYTES) {
    return 'Password must be at most 72 characters';
  }
  if (!/\p{L}/u.test(password)) return 'Password must contain a letter';
  if (!/\d/.test(password)) return 'Password must contain a number';
  return undefined;
}

export function validateName(name: string): string | undefined {
  const value = name.trim();
  if (!value) return 'Name is required';
  if (value.length < 2) return 'Name must be at least 2 characters';
  if (value.length > 50) return 'Name must be at most 50 characters';
  return undefined;
}

/** Drops fields without an error, so an empty object means "valid". */
function compact<Field extends string>(errors: FieldErrors<Field>): FieldErrors<Field> {
  return Object.fromEntries(
    Object.entries(errors).filter(([, message]) => message !== undefined),
  ) as FieldErrors<Field>;
}

export function validateLogin(values: Record<LoginField, string>): FieldErrors<LoginField> {
  return compact({
    email: validateEmail(values.email),
    password: values.password ? undefined : 'Password is required',
  });
}

export function validateSignup(values: Record<SignupField, string>): FieldErrors<SignupField> {
  return compact({
    name: validateName(values.name),
    email: validateEmail(values.email),
    password: validateNewPassword(values.password),
  });
}

export function validatePasswordChange(
  values: Record<PasswordChangeField, string>,
): FieldErrors<PasswordChangeField> {
  const { currentPassword, newPassword, confirmPassword } = values;
  return compact({
    currentPassword: currentPassword ? undefined : 'Current password is required',
    newPassword:
      validateNewPassword(newPassword) ??
      (newPassword === currentPassword
        ? 'New password must be different from the current one'
        : undefined),
    confirmPassword: confirmPassword === newPassword ? undefined : 'The passwords do not match',
  });
}

export function validatePasswordReset(
  values: Record<PasswordResetField, string>,
): FieldErrors<PasswordResetField> {
  return compact({
    password: validateNewPassword(values.password),
    confirmPassword:
      values.confirmPassword === values.password ? undefined : 'The passwords do not match',
  });
}

export function validateAccountDeletion(
  values: Record<DeleteAccountField, string>,
  accountEmail: string,
): FieldErrors<DeleteAccountField> {
  const matches = values.email.trim().toLowerCase() === accountEmail.toLowerCase();
  return compact({
    email: matches ? undefined : 'Type your email address exactly as shown',
    password: values.password ? undefined : 'Password is required',
  });
}

export function hasErrors(errors: Record<string, string | undefined>): boolean {
  return Object.values(errors).some(Boolean);
}

/** Server field errors (from a 400/409 response) for the fields a form shows. */
export function serverFieldErrors<Field extends string>(
  details: ApiErrorDetail[],
  fields: readonly Field[],
): FieldErrors<Field> {
  const errors: FieldErrors<Field> = {};
  for (const detail of details) {
    const field = detail.field as Field | undefined;
    if (field && fields.includes(field) && !errors[field]) errors[field] = detail.message;
  }
  return errors;
}
