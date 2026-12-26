import type { ReactElement } from 'react';
import { useAuth } from '../../hooks/useAuth';
import { useAuthForm } from '../../hooks/useAuthForm';
import { validateSignup, type SignupField } from '../../utils/validation';
import { Button } from '../common/Button';
import { TextField } from '../common/TextField';
import { PasswordInput } from './PasswordInput';
import styles from './AuthForms.module.css';

const FIELDS: readonly SignupField[] = ['name', 'email', 'password'];

export function SignupForm(): ReactElement {
  const { register } = useAuth();
  const form = useAuthForm<SignupField>({
    initial: { name: '', email: '', password: '' },
    fields: FIELDS,
    validate: validateSignup,
    submit: (values) =>
      register({
        name: values.name.trim(),
        email: values.email.trim(),
        password: values.password,
      }),
  });

  return (
    <form className={styles.form} onSubmit={form.onSubmit} noValidate aria-label="Sign up">
      {form.formError && (
        <p className={styles.formError} role="alert">
          {form.formError}
        </p>
      )}
      <TextField
        label="Name"
        name="name"
        autoComplete="name"
        value={form.values.name}
        onChange={form.onChange}
        error={form.errors.name}
      />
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
        autoComplete="new-password"
        value={form.values.password}
        onChange={form.onChange}
        error={form.errors.password}
        hint="At least 8 characters, with a letter and a number."
      />
      <Button type="submit" fullWidth size="lg" loading={form.submitting}>
        Create account
      </Button>
    </form>
  );
}
