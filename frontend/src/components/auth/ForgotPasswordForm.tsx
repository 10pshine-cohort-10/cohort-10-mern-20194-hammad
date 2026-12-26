import type { ReactElement } from 'react';
import { authApi } from '../../api/auth.api';
import { useAuthForm } from '../../hooks/useAuthForm';
import { validateEmail } from '../../utils/validation';
import { Button } from '../common/Button';
import { TextField } from '../common/TextField';
import styles from './AuthForms.module.css';

type Props = {
  initialEmail: string;
  /** Called with the address once the request was accepted. */
  onSent: (email: string) => void;
};

export function ForgotPasswordForm({ initialEmail, onSent }: Props): ReactElement {
  const form = useAuthForm<'email'>({
    initial: { email: initialEmail },
    fields: ['email'],
    validate: ({ email }) => ({ email: validateEmail(email) }),
    submit: async (values) => {
      const email = values.email.trim();
      await authApi.forgotPassword(email);
      onSent(email);
    },
  });

  return (
    <form className={styles.form} onSubmit={form.onSubmit} noValidate aria-label="Forgot password">
      {form.formError && (
        <p className={styles.formError} role="alert">
          {form.formError}
        </p>
      )}
      <TextField
        label="Email"
        name="email"
        type="email"
        autoComplete="email"
        value={form.values.email}
        onChange={form.onChange}
        error={form.errors.email}
      />
      <Button type="submit" fullWidth size="lg" loading={form.submitting}>
        Email me a link
      </Button>
    </form>
  );
}
