import type { ReactElement } from 'react';
import { usersApi } from '../../api/users.api';
import { useAuth } from '../../hooks/useAuth';
import { useAuthForm } from '../../hooks/useAuthForm';
import { useToast } from '../../hooks/useToast';
import { validatePasswordChange, type PasswordChangeField } from '../../utils/validation';
import { PasswordInput } from '../auth/PasswordInput';
import { Button } from '../common/Button';
import styles from './Profile.module.css';

const FIELDS: readonly PasswordChangeField[] = [
  'currentPassword',
  'newPassword',
  'confirmPassword',
];

export function ChangePasswordForm(): ReactElement {
  const { updateUser } = useAuth();
  const toast = useToast();
  const form = useAuthForm<PasswordChangeField>({
    initial: { currentPassword: '', newPassword: '', confirmPassword: '' },
    fields: FIELDS,
    validate: validatePasswordChange,
    submit: async ({ currentPassword, newPassword }) => {
      updateUser(await usersApi.changePassword({ currentPassword, newPassword }));
      toast.success('Password changed. Other devices have been logged out.');
    },
    resetOnSuccess: true,
  });

  return (
    <section className={styles.card} aria-labelledby="password-heading">
      <h2 id="password-heading" className={styles.heading}>
        Change password
      </h2>
      <form
        className={styles.form}
        onSubmit={form.onSubmit}
        noValidate
        aria-labelledby="password-heading"
      >
        {form.formError && (
          <p className={styles.formError} role="alert">
            {form.formError}
          </p>
        )}
        <PasswordInput
          label="Current password"
          name="currentPassword"
          autoComplete="current-password"
          value={form.values.currentPassword}
          onChange={form.onChange}
          error={form.errors.currentPassword}
        />
        <PasswordInput
          label="New password"
          name="newPassword"
          autoComplete="new-password"
          value={form.values.newPassword}
          onChange={form.onChange}
          error={form.errors.newPassword}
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
        <div className={styles.actions}>
          <Button type="submit" loading={form.submitting}>
            Change password
          </Button>
        </div>
      </form>
    </section>
  );
}
