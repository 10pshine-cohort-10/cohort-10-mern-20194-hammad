import { useCallback, useMemo, type Dispatch, type SetStateAction } from 'react';
import { notesApi } from '../api/notes.api';
import type { Note } from '../types/models';
import { errorMessage } from './noteMoves';
import type { ToastApi } from './ToastContext';

export interface AttachmentActionsApi {
  /** Uploads a file to a note. Resolves to the saved note, or null (with a message) if it failed. */
  addAttachment: (
    id: string,
    file: File,
    onProgress?: (sent: number) => void,
  ) => Promise<Note | null>;
  /** Deletes an attachment for good. Resolves to the saved note, or null if it failed. */
  removeAttachment: (id: string, attachmentId: string) => Promise<Note | null>;
}

type Deps = {
  setNotes: Dispatch<SetStateAction<Note[]>>;
  toast: ToastApi;
};

/** Adding and removing attachments, for NotesProvider. */
export function useAttachmentActions({ setNotes, toast }: Deps): AttachmentActionsApi {
  const show = useCallback(
    ({ id, attachments, updatedAt }: Note): void =>
      // Only these: an upload takes a while, and the note may have changed meanwhile.
      setNotes((current) =>
        current.map((note) => (note.id === id ? { ...note, attachments, updatedAt } : note)),
      ),
    [setNotes],
  );

  const addAttachment = useCallback<AttachmentActionsApi['addAttachment']>(
    async (id, file, onProgress) => {
      try {
        const saved = await notesApi.addAttachment(id, file, onProgress);
        show(saved);
        return saved;
      } catch (err) {
        toast.error(`Could not attach “${file.name}”. ${errorMessage(err)}`);
        return null;
      }
    },
    [show, toast],
  );

  const removeAttachment = useCallback<AttachmentActionsApi['removeAttachment']>(
    async (id, attachmentId) => {
      try {
        const saved = await notesApi.removeAttachment(id, attachmentId);
        show(saved);
        return saved;
      } catch (err) {
        toast.error(`Could not remove the attachment. ${errorMessage(err)}`);
        return null;
      }
    },
    [show, toast],
  );

  return useMemo(() => ({ addAttachment, removeAttachment }), [addAttachment, removeAttachment]);
}
