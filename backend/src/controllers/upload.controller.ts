import type { Request, RequestHandler, Response } from 'express';
import type { UploadService } from '../services/upload.service';
import type { ApiSuccess } from '../types/api';
import type { NoteRecord } from '../types/note';
import type { PublicUser } from '../types/user';
import { asyncHandler } from '../utils/asyncHandler';
import { currentUserId } from '../utils/currentUserId';
import { fileError, type UploadedFile } from '../utils/fileTypes';
import type { IdParams } from '../validators/common.schemas';
import type { AttachmentParams } from '../validators/note.schemas';

export interface UploadControllerDeps {
  uploadService: UploadService;
}

export interface UploadController {
  addAttachment: RequestHandler<IdParams>;
  removeAttachment: RequestHandler<AttachmentParams>;
  setAvatar: RequestHandler;
  removeAvatar: RequestHandler;
}

type NoteResponse = Response<ApiSuccess<{ note: NoteRecord }>>;
type UserResponse = Response<ApiSuccess<{ user: PublicUser }>>;

/** The upload middleware runs first and refuses a request without a file. */
function uploaded(req: Pick<Request, 'file'>): UploadedFile {
  if (!req.file) throw fileError('Choose a file', 'FILE_REQUIRED');
  return req.file;
}

/** File names are the user's content, so they are never logged. */
export function createUploadController({ uploadService }: UploadControllerDeps): UploadController {
  return {
    addAttachment: asyncHandler<IdParams>(async (req, res: NoteResponse) => {
      const userId = currentUserId(req);
      const note = await uploadService.addAttachment(userId, req.params.id, uploaded(req));
      const added = note.attachments.at(-1);
      req.log.info(
        {
          userId,
          noteId: note.id,
          kind: added?.kind,
          sizeBytes: added?.sizeBytes,
          action: 'attach',
        },
        'note.attachment_added',
      );
      res.status(201).json({ success: true, data: { note } });
    }),

    removeAttachment: asyncHandler<AttachmentParams>(async (req, res: NoteResponse) => {
      const userId = currentUserId(req);
      const { id, attId } = req.params;
      const note = await uploadService.removeAttachment(userId, id, attId);
      req.log.info(
        { userId, noteId: id, attachmentId: attId, action: 'detach' },
        'note.attachment_removed',
      );
      res.json({ success: true, data: { note } });
    }),

    setAvatar: asyncHandler(async (req, res: UserResponse) => {
      const userId = currentUserId(req);
      const user = await uploadService.setAvatar(userId, uploaded(req));
      req.log.info({ userId, action: 'set_avatar' }, 'user.avatar_set');
      res.json({ success: true, data: { user } });
    }),

    removeAvatar: asyncHandler(async (req, res: UserResponse) => {
      const userId = currentUserId(req);
      const user = await uploadService.removeAvatar(userId);
      req.log.info({ userId, action: 'remove_avatar' }, 'user.avatar_removed');
      res.json({ success: true, data: { user } });
    }),
  };
}
