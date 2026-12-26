import { useId, type ReactElement } from 'react';
import { usersApi } from '../../api/users.api';
import { useAuth } from '../../hooks/useAuth';
import { useAuthForm } from '../../hooks/useAuthForm';
import { useToast } from '../../hooks/useToast';
import { validateAccountDeletion, type DeleteAccountField } from '../../utils/validation';
import { PasswordInput } from '../auth/PasswordInput';
import { Button } from '../common/Button';
import { Modal } from '../common/Modal';
import { TextField } from '../common/TextField';
import styles from './Profile.module.css';

type Props = {
  email: string;
  onClose: () => void;
};

/** The last check before deleting: type your email and your password. */
export function DeleteAccountDialog({ email, onClose }: Props): ReactElement {
  const { endSession } = useAuth();
  const toast = useToast();
  const formId = useId();
  const form = useAuthForm<DeleteAccountField>({
    initial: { email: '', password: '' },
    fields: ['email', 'password'],
    validate: (values) => validateAccountDeletion(values, email),
    submit: async ({ password }) => {
      await usersApi.deleteAccount(password);
      toast.success('Your account was deleted');
      endSession();
    },
  });

  return (
    <Modal
      open
      onClose={onClose}
      title="Delete your account?"
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" form={formId} variant="danger" loading={form.submitting}>
            Delete account
          </Button>
        </>
      }
    >
      <form
        id={formId}
        className={styles.form}
        onSubmit={form.onSubmit}
        noValidate
        aria-label="Delete account"
      >
        <p>
          This deletes your account and all your notes for good. To confirm, type your email address{' '}
          <strong className={styles.confirmEmail}>{email}</strong> and your password.
        </p>
        {form.formError && (
          <p className={styles.formError} role="alert">
            {form.formError}
          </p>
        )}
        <TextField
          label="Your email"
          name="email"
          type="email"
          autoComplete="off"
          data-autofocus
          value={form.values.email}
          onChange={form.onChange}
          error={form.errors.email}
        />
        <PasswordInput
          label="Your password"
          name="password"
          autoComplete="current-password"
          value={form.values.password}
          onChange={form.onChange}
          error={form.errors.password}
        />
      </form>
    </Modal>
  );
}
