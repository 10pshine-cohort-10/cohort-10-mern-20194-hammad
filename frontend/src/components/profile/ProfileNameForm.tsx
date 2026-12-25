import type { ReactElement } from 'react';
import { usersApi } from '../../api/users.api';
import { useAuth } from '../../hooks/useAuth';
import { useAuthForm } from '../../hooks/useAuthForm';
import { useToast } from '../../hooks/useToast';
import { validateName } from '../../utils/validation';
import { Button } from '../common/Button';
import { TextField } from '../common/TextField';
import styles from './Profile.module.css';

type Props = {
  name: string;
  /** Called after saving or cancelling. */
  onDone: () => void;
};

export function ProfileNameForm({ name, onDone }: Props): ReactElement {
  const { updateUser } = useAuth();
  const toast = useToast();
  const form = useAuthForm<'name'>({
    initial: { name },
    fields: ['name'],
    validate: (values) => ({ name: validateName(values.name) }),
    submit: async (values) => {
      const next = values.name.trim();
      if (next !== name) {
        updateUser(await usersApi.updateName(next));
        toast.success('Name updated');
      }
      onDone();
    },
  });

  return (
    <form
      className={styles.nameForm}
      onSubmit={form.onSubmit}
      onKeyDown={(event) => {
        if (event.key === 'Escape') onDone();
      }}
      noValidate
      aria-label="Edit name"
    >
      {form.formError && (
        <p className={styles.formError} role="alert">
          {form.formError}
        </p>
      )}
      <TextField
        label="Name"
        name="name"
        autoComplete="name"
        autoFocus
        value={form.values.name}
        onChange={form.onChange}
        error={form.errors.name}
      />
      <div className={styles.actions}>
        <Button type="submit" size="sm" loading={form.submitting}>
          Save
        </Button>
        <Button variant="secondary" size="sm" onClick={onDone}>
          Cancel
        </Button>
      </div>
    </form>
  );
}
