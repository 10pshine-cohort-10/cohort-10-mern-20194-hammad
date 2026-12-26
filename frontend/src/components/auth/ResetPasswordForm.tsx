import type { ReactElement } from 'react';
import { authApi } from '../../api/auth.api';
import { ApiRequestError } from '../../api/client';
import { useAuthForm } from '../../hooks/useAuthForm';
import { validatePasswordReset, type PasswordResetField } from '../../utils/validation';
import { Button } from '../common/Button';
import { PasswordInput } from './PasswordInput';
import styles from './AuthForms.module.css';

const FIELDS: readonly PasswordResetField[] = ['password', 'confirmPassword'];

type Props = {
  token: string;
  onReset: () => void;
  /** Called with the server's TOKEN_* code when the link no longer works. */
  onBadLink: (code: string) => void;
};

export function ResetPasswordForm({ token, onReset, onBadLink }: Props): ReactElement {
  const form = useAuthForm<PasswordResetField>({
    initial: { password: '', confirmPassword: '' },
    fields: FIELDS,
    validate: validatePasswordReset,
    submit: async ({ password }) => {
      try {
        await authApi.resetPassword({ token, password });
      } catch (err) {
        if (!(err instanceof ApiRequestError) || !err.code.startsWith('TOKEN_')) throw err;
        onBadLink(err.code);
        return;
      }
      onReset();
    },
  });

  return (
    <form className={styles.form} onSubmit={form.onSubmit} noValidate aria-label="Reset password">
      {form.formError && (
        <p className={styles.formError} role="alert">
          {form.formError}
        </p>
      )}
      <PasswordInput
        label="New password"
        name="password"
        autoComplete="new-password"
        value={form.values.password}
        onChange={form.onChange}
        error={form.errors.password}
        hint="At least 8 characters, with a letter and a number."
      />
      <PasswordInput
        label="Confirm new password"
        name="confirmPassword"
        autoComplete="new-password"
        value={form.values.confirmPassword}
        onChange={form.onChange}
        error={form.errors.confirmPassword}
      />
      <Button type="submit" fullWidth size="lg" loading={form.submitting}>
        Set new password
      </Button>
    </form>
  );
}
