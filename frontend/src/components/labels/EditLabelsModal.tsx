import { useState, type FormEvent, type ReactElement } from 'react';
import { useLabels } from '../../hooks/useLabels';
import { useToast } from '../../hooks/useToast';
import { MAX_LABEL_NAME_LENGTH } from '../../utils/labels';
import { Button } from '../common/Button';
import { Icon } from '../common/Icon';
import { Modal } from '../common/Modal';
import { LabelRow } from './LabelRow';
import styles from './EditLabelsModal.module.css';

type Props = {
  open: boolean;
  onClose: () => void;
};

const errorText = (err: unknown): string =>
  err instanceof Error ? err.message : 'Something went wrong. Try again.';

/** Create, rename and delete labels. Each change is saved at once. */
export function EditLabelsModal({ open, onClose }: Props): ReactElement | null {
  const { labels, createLabel } = useLabels();
  const toast = useToast();
  const [name, setName] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);

  const create = async (event: FormEvent): Promise<void> => {
    event.preventDefault();
    const trimmed = name.trim();
    if (!trimmed || creating) return;
    setCreating(true);
    setError(null);
    try {
      await createLabel(trimmed);
      setName('');
      toast.success('Label created');
    } catch (err) {
      setError(errorText(err));
    } finally {
      setCreating(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Edit labels"
      size="sm"
      footer={<Button onClick={onClose}>Done</Button>}
    >
      <form className={styles.create} onSubmit={(event) => void create(event)}>
        <Icon name="plus" size={18} />
        <input
          className={styles.input}
          value={name}
          onChange={(event) => {
            setName(event.target.value);
            setError(null);
          }}
          placeholder="Create new label"
          aria-label="New label name"
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? 'new-label-error' : undefined}
          maxLength={MAX_LABEL_NAME_LENGTH}
        />
        <Button type="submit" variant="secondary" loading={creating} disabled={!name.trim()}>
          Create
        </Button>
      </form>
      {error && (
        <p id="new-label-error" className={styles.error} role="alert">
          {error}
        </p>
      )}

      {labels.length === 0 ? (
        <p className={styles.empty}>No labels yet. Labels group notes, like tags.</p>
      ) : (
        <ul className={styles.list} aria-label="Your labels">
          {labels.map((label) => (
            <LabelRow key={label.id} label={label} />
          ))}
        </ul>
      )}
    </Modal>
  );
}
