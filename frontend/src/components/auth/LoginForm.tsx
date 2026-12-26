import type { ReactElement } from 'react';
import { Link } from 'react-router';
import { useAuth } from '../../hooks/useAuth';
import { useAuthForm } from '../../hooks/useAuthForm';
import { validateLogin, type LoginField } from '../../utils/validation';
import { Button } from '../common/Button';
import { TextField } from '../common/TextField';
import { PasswordInput } from './PasswordInput';
import styles from './AuthForms.module.css';

const FIELDS: readonly LoginField[] = ['email', 'password'];

export function LoginForm(): ReactElement {
  const { login } = useAuth();
  const form = useAuthForm<LoginField>({
    initial: { email: '', password: '' },
    fields: FIELDS,
    validate: validateLogin,
    submit: (values) => login({ email: values.email.trim(), password: values.password }),
  });

  return (
    <form className={styles.form} onSubmit={form.onSubmit} noValidate aria-label="Log in">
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
      <PasswordInput
        label="Password"
        name="password"
        autoComplete="current-password"
        value={form.values.password}
        onChange={form.onChange}
        error={form.errors.password}
      />
      <Link
        to="/forgot-password"
        // The next page starts with the address typed here.
        state={{ email: form.values.email }}
        className={styles.forgot}
      >
        Forgot password?
      </Link>
      <Button type="submit" fullWidth size="lg" loading={form.submitting}>
        Log in
      </Button>
    </form>
  );
}
