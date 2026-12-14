import { useState, type ChangeEvent, type FormEvent } from 'react';
import { ApiRequestError } from '../api/client';
import { hasErrors, serverFieldErrors, type FieldErrors } from '../utils/validation';

export interface AuthFormOptions<Field extends string> {
  initial: Record<Field, string>;
  fields: readonly Field[];
  validate: (values: Record<Field, string>) => FieldErrors<Field>;
  submit: (values: Record<Field, string>) => Promise<unknown>;
}

export interface AuthForm<Field extends string> {
  values: Record<Field, string>;
  errors: FieldErrors<Field>;
  formError: string | null;
  submitting: boolean;
  onChange: (event: ChangeEvent<HTMLInputElement>) => void;
  onSubmit: (event: FormEvent<HTMLFormElement>) => void;
}

/**
 * State for the login and signup forms: values, client validation, then the request. Server
 * field errors (400/409) land on their fields; anything else becomes one form-level message.
 */
export function useAuthForm<Field extends string>({
  initial,
  fields,
  validate,
  submit,
}: AuthFormOptions<Field>): AuthForm<Field> {
  const [values, setValues] = useState(initial);
  const [errors, setErrors] = useState<FieldErrors<Field>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const onChange = (event: ChangeEvent<HTMLInputElement>): void => {
    const field = event.target.name as Field;
    const { value } = event.target;
    setValues((prev) => ({ ...prev, [field]: value }));
    // Clear the field's error as soon as the user edits it.
    setErrors((prev) => (prev[field] ? { ...prev, [field]: undefined } : prev));
  };

  const run = async (): Promise<void> => {
    const clientErrors = validate(values);
    setErrors(clientErrors);
    setFormError(null);
    if (hasErrors(clientErrors)) return;

    setSubmitting(true);
    try {
      await submit(values);
    } catch (err) {
      const fieldErrors =
        err instanceof ApiRequestError ? serverFieldErrors(err.details, fields) : {};
      if (hasErrors(fieldErrors)) setErrors(fieldErrors);
      else setFormError(err instanceof Error ? err.message : 'Something went wrong');
      setSubmitting(false);
    }
    // On success the route guard navigates away, so the form unmounts while "submitting".
  };

  const onSubmit = (event: FormEvent<HTMLFormElement>): void => {
    event.preventDefault();
    if (!submitting) void run();
  };

  return { values, errors, formError, submitting, onChange, onSubmit };
}
