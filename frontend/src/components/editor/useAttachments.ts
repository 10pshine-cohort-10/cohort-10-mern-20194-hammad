import { useRef, useState } from 'react';
import { useNotes } from '../../hooks/useNotes';
import type { Note } from '../../types/models';
import { fileProblem, MAX_ATTACHMENTS } from '../../utils/attachments';

/** A chosen file that isn't on the server yet. */
export interface PendingFile {
  key: number;
  file: File;
  /** The part sent, 0 to 1; null while it waits. */
  progress: number | null;
}

export interface AttachmentsDraft {
  pending: PendingFile[];
  /** No room for another file. */
  full: boolean;
  /**
   * Uploads the files, or keeps them until a new note is saved. Returns what is wrong with those
   * it left out, or null.
   */
  add: (files: File[]) => string | null;
  /** Takes back a file that waits for a new note to be saved. */
  takeBack: (key: number) => void;
  /** Uploads the waiting files to the note, once it exists. */
  uploadTo: (noteId: string) => Promise<void>;
  /** Deletes an attachment of the note. */
  remove: (attachmentId: string) => Promise<void>;
}

/** The attachments in the editor. Uploads go one by one, and go on if the editor is closed. */
export function useAttachments(
  note: Note | null,
  onNoteChange?: (note: Note) => void,
): AttachmentsDraft {
  const { addAttachment, removeAttachment } = useNotes();
  const [pending, setPending] = useState<PendingFile[]>([]);
  const nextKey = useRef(0);
  const queue = useRef(Promise.resolve());
  const room = MAX_ATTACHMENTS - (note?.attachments.length ?? 0) - pending.length;

  const upload = (noteId: string, files: PendingFile[]): Promise<void> => {
    const setProgress = (key: number, progress: number): void =>
      setPending((current) =>
        current.map((item) => (item.key === key ? { ...item, progress } : item)),
      );
    queue.current = queue.current.then(async () => {
      for (const { key, file } of files) {
        setProgress(key, 0);
        const saved = await addAttachment(noteId, file, (sent) => setProgress(key, sent));
        setPending((current) => current.filter((item) => item.key !== key));
        if (saved) onNoteChange?.(saved);
      }
    });
    return queue.current;
  };

  return {
    pending,
    full: room <= 0,
    add: (files) => {
      const problems = files.map((file) => fileProblem(file));
      const good = files.filter((_, index) => problems[index] === null);
      const added = good
        .slice(0, Math.max(0, room))
        .map((file) => ({ key: nextKey.current++, file, progress: null }));
      setPending((current) => [...current, ...added]);
      if (note) void upload(note.id, added);
      return (
        problems.find((problem) => problem !== null) ??
        (good.length > added.length
          ? `A note can have at most ${MAX_ATTACHMENTS} attachments.`
          : null)
      );
    },
    takeBack: (key) => setPending((current) => current.filter((item) => item.key !== key)),
    uploadTo: (noteId) => upload(noteId, pending),
    remove: async (attachmentId) => {
      const saved = note && (await removeAttachment(note.id, attachmentId));
      if (saved) onNoteChange?.(saved);
    },
  };
}
