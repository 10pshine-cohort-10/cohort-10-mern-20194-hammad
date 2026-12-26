import { useRef, useState, type ReactElement } from 'react';
import { errorMessage } from '../../context/noteMoves';
import { useToast } from '../../hooks/useToast';
import type { Attachment } from '../../types/models';
import { formatBytes, originalFile, sizedImage } from '../../utils/attachments';
import { downloadFrom } from '../../utils/download';
import { ConfirmDialog } from '../common/ConfirmDialog';
import { Icon } from '../common/Icon';
import styles from './Attachments.module.css';
import type { PendingFile } from './useAttachments';

type Props = {
  attachments: Attachment[];
  pending: PendingFile[];
  /** The note is being saved: waiting files can't be taken back. */
  disabled: boolean;
  onRemove: (attachmentId: string) => Promise<void>;
  onTakeBack: (key: number) => void;
};

function Progress({ progress, name }: { progress: number | null; name: string }): ReactElement {
  if (progress === null) return <span className={styles.size}>Uploads when you save</span>;
  // Everything is sent: the server is still storing it, for how long isn't known.
  const value = progress < 1 ? progress : undefined;
  return <progress className={styles.progress} value={value} aria-label={`Uploading ${name}`} />;
}

/** A note's files in the editor: pictures as thumbnails; open, download or delete each one. */
export function Attachments({
  attachments,
  pending,
  disabled,
  onRemove,
  onTakeBack,
}: Props): ReactElement | null {
  const toast = useToast();
  const listRef = useRef<HTMLUListElement>(null);
  const [confirming, setConfirming] = useState<Attachment | null>(null);
  const [removing, setRemoving] = useState<string | null>(null);

  /** The button that was pressed goes away: keep the keyboard in the dialog. */
  const keepFocus = (): void => listRef.current?.closest<HTMLElement>('[role="dialog"]')?.focus();

  const download = async ({ url, originalName }: Attachment): Promise<void> => {
    try {
      await downloadFrom(originalFile(url), originalName);
    } catch (err) {
      toast.error(`Could not download “${originalName}”. ${errorMessage(err)}`);
    }
  };

  const remove = async ({ id }: Attachment): Promise<void> => {
    setConfirming(null);
    setRemoving(id);
    keepFocus();
    await onRemove(id);
    setRemoving(null);
  };

  if (attachments.length + pending.length === 0) return null;

  return (
    <>
      <ul className={styles.list} aria-label="Attachments" ref={listRef}>
        {attachments.map((file) => (
          <li key={file.id} className={styles.item} aria-busy={removing === file.id || undefined}>
            <a href={file.url} target="_blank" rel="noopener noreferrer" className={styles.open}>
              {file.kind === 'image' ? (
                <img src={sizedImage(file.url, 160)} alt="" className={styles.thumbnail} />
              ) : (
                <span className={styles.thumbnail}>
                  <Icon name="file" />
                </span>
              )}
              <span className={styles.text}>
                <span className={styles.name}>{file.originalName}</span>
                <span className={styles.size}>{formatBytes(file.sizeBytes)}</span>
              </span>
            </a>
            <button
              type="button"
              className={styles.button}
              onClick={() => void download(file)}
              aria-label={`Download ${file.originalName}`}
              title="Download"
            >
              <Icon name="download" size={16} />
            </button>
            <button
              type="button"
              className={styles.button}
              disabled={removing === file.id}
              onClick={() => setConfirming(file)}
              aria-label={`Remove ${file.originalName}`}
              title="Remove"
            >
              <Icon name="close" size={16} />
            </button>
          </li>
        ))}
        {pending.map(({ key, file, progress }) => (
          <li key={key} className={styles.item}>
            <span className={styles.thumbnail}>
              <Icon name="paperclip" />
            </span>
            <span className={styles.text}>
              <span className={styles.name}>{file.name}</span>
              <Progress progress={progress} name={file.name} />
            </span>
            {progress === null && (
              <button
                type="button"
                className={styles.button}
                disabled={disabled}
                onClick={() => {
                  keepFocus();
                  onTakeBack(key);
                }}
                aria-label={`Remove ${file.name}`}
                title="Remove"
              >
                <Icon name="close" size={16} />
              </button>
            )}
          </li>
        ))}
      </ul>
      <ConfirmDialog
        open={confirming !== null}
        title="Remove attachment?"
        confirmLabel="Remove"
        danger
        onConfirm={() => confirming && void remove(confirming)}
        onCancel={() => setConfirming(null)}
      >
        “{confirming?.originalName}” will be deleted for good, right away.
      </ConfirmDialog>
    </>
  );
}
