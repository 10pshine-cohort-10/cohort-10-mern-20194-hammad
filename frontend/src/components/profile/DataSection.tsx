import { useRef, useState, type ChangeEvent, type ReactElement } from 'react';
import { notesApi } from '../../api/notes.api';
import { errorMessage } from '../../context/noteMoves';
import { useLabels } from '../../hooks/useLabels';
import { useNotes } from '../../hooks/useNotes';
import { useToast } from '../../hooks/useToast';
import type { ImportResult } from '../../types/models';
import { MAX_IMPORT_BYTES, saveFile } from '../../utils/download';
import { Button } from '../common/Button';
import { Icon } from '../common/Icon';
import styles from './Profile.module.css';

/** How many problems to list before "and N more". */
const MAX_PROBLEMS = 10;

const count = (n: number): string => `${n} ${n === 1 ? 'note' : 'notes'}`;

type Props = {
  /** Runs after notes were added, to refresh the counts. */
  onImported: () => void;
};

/** Export all notes to a file, and import them back (here or in another account). */
export function DataSection({ onImported }: Props): ReactElement {
  const { reload: reloadNotes } = useNotes();
  const { reload: reloadLabels } = useLabels();
  const toast = useToast();
  const inputRef = useRef<HTMLInputElement>(null);
  const [exporting, setExporting] = useState(false);
  const [importing, setImporting] = useState(false);
  const [result, setResult] = useState<ImportResult | null>(null);
  const [error, setError] = useState<string | null>(null);

  const exportAll = async (): Promise<void> => {
    setExporting(true);
    try {
      saveFile(await notesApi.exportAll());
    } catch (err) {
      toast.error(`Could not export your notes. ${errorMessage(err)}`);
    } finally {
      setExporting(false);
    }
  };

  const importFile = async (event: ChangeEvent<HTMLInputElement>): Promise<void> => {
    const file = event.target.files?.[0];
    // So choosing the same file again counts as a change.
    event.target.value = '';
    if (!file) return;
    setResult(null);
    setError(null);
    if (file.size > MAX_IMPORT_BYTES) {
      setError('The file is larger than 2 MB.');
      return;
    }
    setImporting(true);
    try {
      const summary = await notesApi.importNotes(file);
      setResult(summary);
      if (summary.imported > 0) {
        reloadNotes();
        reloadLabels();
        onImported();
      }
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setImporting(false);
    }
  };

  return (
    <section className={styles.card} aria-labelledby="data-heading">
      <h2 id="data-heading" className={styles.heading}>
        Export and import
      </h2>
      <p className={styles.muted}>
        The export has every note outside the trash, with labels, colours and reminders, but not
        attached files. An import adds the notes in such a file to yours: up to 500 notes and 2 MB
        at a time. Importing the same file twice adds the notes twice.
      </p>
      <div className={styles.actions}>
        <Button
          variant="secondary"
          icon={<Icon name="download" size={18} />}
          loading={exporting}
          onClick={() => void exportAll()}
        >
          Export all notes
        </Button>
        <Button
          variant="secondary"
          icon={<Icon name="upload" size={18} />}
          loading={importing}
          onClick={() => inputRef.current?.click()}
        >
          Import notes
        </Button>
        {/* Opened by the button above, which is what keyboard and screen reader users reach. */}
        <input
          ref={inputRef}
          type="file"
          accept=".json,application/json"
          hidden
          data-testid="import-file"
          onChange={(event) => void importFile(event)}
        />
      </div>
      {error && (
        <p className={styles.formError} role="alert">
          {error}
        </p>
      )}
      <div role="status">
        {result && (
          <div className={styles.importResult}>
            <p>
              {result.imported === 0 && result.skipped === 0
                ? 'The file has no notes.'
                : `${count(result.imported)} imported${
                    result.skipped > 0 ? `, ${count(result.skipped)} skipped` : ''
                  }.`}
            </p>
            {result.errors.length > 0 && (
              <ul>
                {result.errors.slice(0, MAX_PROBLEMS).map(({ note, message }) => (
                  <li key={`${note}-${message}`}>
                    {note === null ? message : `Note ${note}: ${message}`}
                  </li>
                ))}
                {result.errors.length > MAX_PROBLEMS && (
                  <li>and {result.errors.length - MAX_PROBLEMS} more</li>
                )}
              </ul>
            )}
          </div>
        )}
      </div>
    </section>
  );
}
