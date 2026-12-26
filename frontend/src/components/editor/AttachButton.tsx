import { useRef, type ChangeEvent, type ReactElement } from 'react';
import { FILE_ACCEPT, MAX_ATTACHMENTS } from '../../utils/attachments';
import { Icon } from '../common/Icon';

type Props = {
  className?: string | undefined;
  /** The note has as many attachments as it can. */
  full: boolean;
  disabled: boolean;
  onFiles: (files: File[]) => void;
};

/** The paperclip: opens the file chooser, for one or more files. */
export function AttachButton({ className, full, disabled, onFiles }: Props): ReactElement {
  const inputRef = useRef<HTMLInputElement>(null);

  const choose = (event: ChangeEvent<HTMLInputElement>): void => {
    const files = Array.from(event.target.files ?? []);
    // So choosing the same file again counts as a change.
    event.target.value = '';
    if (files.length > 0) onFiles(files);
  };

  return (
    <>
      <button
        type="button"
        className={className}
        disabled={disabled || full}
        onClick={() => inputRef.current?.click()}
        aria-label="Attach files"
        title={
          full
            ? `A note can have at most ${MAX_ATTACHMENTS} attachments`
            : 'Attach pictures (up to 5 MB) or PDF, TXT and DOCX files (up to 10 MB)'
        }
      >
        <Icon name="paperclip" size={18} />
      </button>
      {/* Opened by the button above, which is what keyboard and screen reader users reach. */}
      <input
        ref={inputRef}
        type="file"
        multiple
        accept={FILE_ACCEPT}
        hidden
        data-testid="attach-files"
        onChange={choose}
      />
    </>
  );
}
