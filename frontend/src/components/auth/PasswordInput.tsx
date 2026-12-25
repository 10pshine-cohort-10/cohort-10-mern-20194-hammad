import { useState, type ComponentProps, type ReactElement } from 'react';
import { TextField } from '../common/TextField';
import styles from './AuthForms.module.css';

type Props = Omit<ComponentProps<typeof TextField>, 'type' | 'trailing'>;

/** A TextField for passwords with a show/hide toggle. */
export function PasswordInput(props: Props): ReactElement {
  const [visible, setVisible] = useState(false);

  return (
    <TextField
      {...props}
      type={visible ? 'text' : 'password'}
      trailing={
        <button
          type="button"
          className={styles.toggle}
          onClick={() => setVisible((v) => !v)}
          aria-label={visible ? 'Hide password' : 'Show password'}
          aria-pressed={visible}
        >
          {visible ? 'Hide' : 'Show'}
        </button>
      }
    />
  );
}
