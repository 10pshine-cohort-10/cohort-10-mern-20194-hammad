import { useState, type ReactElement } from 'react';
import { Button } from '../components/common/Button';
import { ConfirmDialog } from '../components/common/ConfirmDialog';
import { Icon } from '../components/common/Icon';
import { NotesList } from '../components/notes/NotesList';
import { useNotes } from '../hooks/useNotes';
import styles from './DashboardPage.module.css';

/** Deleted notes: restore them, delete them for good, or empty the trash. */
export function TrashPage(): ReactElement {
  const { notes, total, query, emptyTrash } = useNotes();
  const [confirming, setConfirming] = useState(false);
  const [emptying, setEmptying] = useState(false);
  // Only once this page's notes are loaded, and not while searching (it empties everything).
  const hasNotes = query.view === 'trash' && notes.length > 0;

  const confirmEmpty = async (): Promise<void> => {
    setConfirming(false);
    setEmptying(true);
    await emptyTrash();
    setEmptying(false);
  };

  return (
    <div className={styles.page}>
      <div className={styles.header}>
        <h1 className={styles.heading}>Trash</h1>
        <div className={styles.actions}>
          <Button
            variant="secondary"
            icon={<Icon name="trash" size={18} />}
            onClick={() => setConfirming(true)}
            disabled={!hasNotes || Boolean(query.q)}
            loading={emptying}
          >
            Empty trash
          </Button>
        </div>
      </div>
      <p className={styles.note}>
        Notes in the trash are deleted for good after 30 days. Each one shows how long it has left.
      </p>

      <NotesList
        view="trash"
        empty={{ title: 'The trash is empty', body: 'Notes you delete appear here first.' }}
      />

      <ConfirmDialog
        open={confirming}
        title="Empty the trash?"
        confirmLabel="Empty trash"
        danger
        onConfirm={() => void confirmEmpty()}
        onCancel={() => setConfirming(false)}
      >
        {total === 1 ? 'The note' : `All ${total} notes`} in the trash will be deleted for good.
        This can’t be undone.
      </ConfirmDialog>
    </div>
  );
}
