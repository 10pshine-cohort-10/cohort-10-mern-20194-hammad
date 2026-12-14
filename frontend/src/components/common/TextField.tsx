import { useId, type InputHTMLAttributes, type ReactElement, type ReactNode } from 'react';
import styles from './TextField.module.css';

type Props = InputHTMLAttributes<HTMLInputElement> & {
  label: string;
  /** Shown under the input in red, and announced with the field. */
  error?: string | undefined;
  /** Helper text under the input. */
  hint?: string;
  /** Content inside the input's right edge (e.g. a show-password button). */
  trailing?: ReactNode;
};

/** A labelled input wired for accessibility: aria-invalid and aria-describedby. */
export function TextField({
  label,
  error,
  hint,
  trailing,
  id,
  className,
  ...inputProps
}: Props): ReactElement {
  const generatedId = useId();
  const inputId = id ?? generatedId;
  const hintId = `${inputId}-hint`;
  const errorId = `${inputId}-error`;
  const describedBy = [error ? errorId : null, hint ? hintId : null].filter(Boolean).join(' ');

  return (
    <div className={`${styles.field} ${className ?? ''}`}>
      <label className={styles.label} htmlFor={inputId}>
        {label}
      </label>
      <div className={`${styles.control} ${error ? styles.invalid : ''}`}>
        <input
          id={inputId}
          className={styles.input}
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy || undefined}
          {...inputProps}
        />
        {trailing}
      </div>
      {error && (
        <p id={errorId} className={styles.error}>
          {error}
        </p>
      )}
      {hint && !error && (
        <p id={hintId} className={styles.hint}>
          {hint}
        </p>
      )}
    </div>
  );
}
