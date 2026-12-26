import { randomUUID } from 'node:crypto';
import type { FileStorage, StoredFile } from '../config/cloudinary';
import type { NoteRepository } from '../repositories/note.repository';
import type { UserRepository } from '../repositories/user.repository';
import type { NoteRecord } from '../types/note';
import { toPublicUser, type PublicUser } from '../types/user';
import { ConflictError, NotFoundError } from '../utils/AppError';
import { checkFile, type UploadedFile } from '../utils/fileTypes';
import { accountGoneError } from './auth.service';
import { noteInTrash, noteNotFound } from './note.service';
import { noRealtime, type RealtimeEmitter } from './realtime.service';

export const MAX_ATTACHMENTS = 5;
/** Profile pictures are kept as squares of this many pixels. */
const AVATAR_SIZE = 400;

export interface UploadService {
  /** Adds a file to a note of the user and answers the note. */
  addAttachment(userId: string, noteId: string, file: UploadedFile): Promise<NoteRecord>;
  removeAttachment(userId: string, noteId: string, attachmentId: string): Promise<NoteRecord>;
  setAvatar(userId: string, file: UploadedFile): Promise<PublicUser>;
  removeAvatar(userId: string): Promise<PublicUser>;
}

export interface UploadServiceDeps {
  notes: Pick<
    NoteRepository,
    'findByIdForUser' | 'addAttachmentForUser' | 'removeAttachmentForUser'
  >;
  users: Pick<UserRepository, 'updateById'>;
  files: FileStorage;
  realtime?: RealtimeEmitter;
}

/** Always the same place, so a new picture replaces the old one. */
export function avatarFile(userId: string): StoredFile {
  return { publicId: `inkwell/${userId}/avatar`, kind: 'image' };
}

function tooManyAttachments(): ConflictError {
  return new ConflictError(
    `A note can have at most ${MAX_ATTACHMENTS} attachments`,
    'ATTACHMENT_LIMIT_REACHED',
  );
}

export function createUploadService({
  notes,
  users,
  files,
  realtime = noRealtime,
}: UploadServiceDeps): UploadService {
  async function checkRoom(userId: string, noteId: string): Promise<void> {
    const note = await notes.findByIdForUser(noteId, userId);
    if (!note) throw noteNotFound();
    if (note.trashedAt) throw noteInTrash();
    if (note.attachments.length >= MAX_ATTACHMENTS) throw tooManyAttachments();
  }

  return {
    async addAttachment(userId, noteId, upload) {
      const { kind, mimeType, name, extension, content } = checkFile(upload);
      await checkRoom(userId, noteId);

      const id = `inkwell/${userId}/${randomUUID()}`;
      // Cloudinary adds a picture's extension to its address, but not another file's.
      const stored: StoredFile = { publicId: kind === 'image' ? id : `${id}.${extension}`, kind };
      const { url } = await files.upload(content, stored);
      try {
        const attachment = {
          ...stored,
          url,
          originalName: name,
          mimeType,
          sizeBytes: content.length,
        };
        const note = await notes.addAttachmentForUser(noteId, userId, attachment, MAX_ATTACHMENTS);
        if (!note) {
          // Deleted, trashed or filled up during the upload.
          await checkRoom(userId, noteId);
          throw tooManyAttachments();
        }
        realtime.emitToUser(userId, 'note:updated', { note });
        return note;
      } catch (err) {
        void files.remove([stored]);
        throw err;
      }
    },

    async removeAttachment(userId, noteId, attachmentId) {
      const removed = await notes.removeAttachmentForUser(noteId, userId, attachmentId);
      if (!removed) {
        const note = await notes.findByIdForUser(noteId, userId);
        if (!note) throw noteNotFound();
        if (note.trashedAt) throw noteInTrash();
        throw new NotFoundError('Attachment not found', 'ATTACHMENT_NOT_FOUND');
      }
      void files.remove([removed.file]);
      realtime.emitToUser(userId, 'note:updated', { note: removed.note });
      return removed.note;
    },

    async setAvatar(userId, upload) {
      const { content } = checkFile(upload);
      const { url } = await files.upload(content, avatarFile(userId), { square: AVATAR_SIZE });
      const user = await users.updateById(userId, { avatarUrl: url });
      if (!user) {
        void files.remove([avatarFile(userId)]);
        throw accountGoneError();
      }
      return toPublicUser(user);
    },

    async removeAvatar(userId) {
      const user = await users.updateById(userId, { avatarUrl: null });
      if (!user) throw accountGoneError();
      void files.remove([avatarFile(userId)]);
      return toPublicUser(user);
    },
  };
}
