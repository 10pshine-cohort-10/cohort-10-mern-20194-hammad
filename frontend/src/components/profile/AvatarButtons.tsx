import { useRef, useState, type ChangeEvent, type ReactElement } from 'react';
import { usersApi } from '../../api/users.api';
import { errorMessage } from '../../context/noteMoves';
import { useAuth } from '../../hooks/useAuth';
import { useToast } from '../../hooks/useToast';
import type { User } from '../../types/models';
import { fileProblem, IMAGE_ACCEPT } from '../../utils/attachments';
import { Button } from '../common/Button';
import styles from './Profile.module.css';

type Props = { hasPicture: boolean };

/** Add, change or remove the profile picture. */
export function AvatarButtons({ hasPicture }: Props): ReactElement {
  const { updateUser } = useAuth();
  const toast = useToast();
  const inputRef = useRef<HTMLInputElement>(null);
  const changeRef = useRef<HTMLDivElement>(null);
  const [busy, setBusy] = useState<'upload' | 'remove' | null>(null);

  const run = async (
    action: 'upload' | 'remove',
    request: () => Promise<User>,
    messages: { done: string; failed: string },
  ): Promise<void> => {
    setBusy(action);
    try {
      updateUser(await request());
      toast.success(messages.done);
      // "Remove photo" goes away: keep the keyboard here.
      if (action === 'remove') changeRef.current?.focus();
    } catch (err) {
      toast.error(`${messages.failed} ${errorMessage(err)}`);
    } finally {
      setBusy(null);
    }
  };

  const choose = (event: ChangeEvent<HTMLInputElement>): void => {
    const file = event.target.files?.[0];
    // So choosing the same file again counts as a change.
    event.target.value = '';
    if (!file) return;
    const problem = fileProblem(file, true);
    if (problem) {
      toast.error(problem);
      return;
    }
    void run('upload', () => usersApi.setAvatar(file), {
      done: 'Photo saved',
      failed: 'Could not save your photo.',
    });
  };

  return (
    <div
      ref={changeRef}
      className={styles.photoButtons}
      role="group"
      aria-label="Profile photo"
      tabIndex={-1}
    >
      <Button
        variant="ghost"
        size="sm"
        loading={busy === 'upload'}
        disabled={busy !== null}
        onClick={() => inputRef.current?.click()}
      >
        {hasPicture ? 'Change photo' : 'Add a photo'}
      </Button>
      {hasPicture && (
        <Button
          variant="ghost"
          size="sm"
          loading={busy === 'remove'}
          disabled={busy !== null}
          onClick={() =>
            void run('remove', usersApi.removeAvatar, {
              done: 'Photo removed',
              failed: 'Could not remove your photo.',
            })
          }
        >
          Remove photo
        </Button>
      )}
      {/* Opened by the button above, which is what keyboard and screen reader users reach. */}
      <input
        ref={inputRef}
        type="file"
        accept={IMAGE_ACCEPT}
        hidden
        data-testid="avatar-file"
        onChange={choose}
      />
    </div>
  );
}
