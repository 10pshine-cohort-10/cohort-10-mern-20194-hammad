import { useState, type KeyboardEvent, type ReactElement } from 'react';
import { useLabels } from '../../hooks/useLabels';
import { useToast } from '../../hooks/useToast';
import type { Label } from '../../types/models';
import { MAX_LABEL_NAME_LENGTH } from '../../utils/labels';
import { Button } from '../common/Button';
import { Icon } from '../common/Icon';
import styles from './EditLabelsModal.module.css';

const errorText = (err: unknown): string =>
  err instanceof Error ? err.message : 'Something went wrong. Try again.';

/** One label in "Edit labels": its name to rename (saved on Enter or leaving the field), and delete. */
export function LabelRow({ label }: { label: Label }): ReactElement {
  const { renameLabel, deleteLabel } = useLabels();
  const toast = useToast();
  const [name, setName] = useState(label.name);
  const [error, setError] = useState<string | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const errorId = `label-${label.id}-error`;

  const rename = async (): Promise<void> => {
    const trimmed = name.trim();
    if (busy || trimmed === label.name) {
      setName(label.name);
      return;
    }
    if (!trimmed) {
      setError('Give the label a name.');
      return;
    }
    setBusy(true);
    try {
      const saved = await renameLabel(label.id, trimmed);
      setName(saved.name);
      setError(null);
    } catch (err) {
      setError(errorText(err));
    } finally {
      setBusy(false);
    }
  };

  const remove = async (): Promise<void> => {
    setBusy(true);
    try {
      await deleteLabel(label.id);
      toast.success(`Label “${label.name}” deleted`);
    } catch (err) {
      toast.error(`Could not delete the label. ${errorText(err)}`);
      setBusy(false);
      setConfirming(false);
    }
  };

  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>): void => {
    if (event.key === 'Enter') {
      event.preventDefault();
      void rename();
    } else if (event.key === 'Escape' && name !== label.name) {
      // Undo the typing; a second Esc closes the dialog.
      event.stopPropagation();
      setName(label.name);
      setError(null);
    }
  };

  if (confirming) {
    return (
      <li className={styles.confirm}>
        <p>Delete “{label.name}”? It is taken off your notes; the notes stay.</p>
        <div className={styles.confirmActions}>
          <Button variant="secondary" onClick={() => setConfirming(false)} disabled={busy}>
            Cancel
          </Button>
          <Button variant="danger" onClick={() => void remove()} loading={busy}>
            Delete
          </Button>
        </div>
      </li>
    );
  }

  return (
    <li>
      <div className={styles.row}>
        <Icon name="label" size={18} />
        <input
          className={styles.input}
          value={name}
          onChange={(event) => {
            setName(event.target.value);
            setError(null);
          }}
          onBlur={() => void rename()}
          onKeyDown={onKeyDown}
          aria-label={`Label name: ${label.name}`}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? errorId : undefined}
          maxLength={MAX_LABEL_NAME_LENGTH}
        />
        <button
          type="button"
          className={styles.iconButton}
          onClick={() => setConfirming(true)}
          aria-label={`Delete label: ${label.name}`}
          title="Delete label"
        >
          <Icon name="trash" size={18} />
        </button>
      </div>
      {error && (
        <p id={errorId} className={styles.error} role="alert">
          {error}
        </p>
      )}
    </li>
  );
}
