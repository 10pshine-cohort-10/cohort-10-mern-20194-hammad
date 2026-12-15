import type { Request, RequestHandler, Response } from 'express';
import type { NoteService } from '../services/note.service';
import type { ApiSuccess } from '../types/api';
import type { NoteRecord, Page } from '../types/note';
import { AppError } from '../utils/AppError';
import { asyncHandler } from '../utils/asyncHandler';
import type { IdParams } from '../validators/common.schemas';
import type { CreateNoteBody, ListNotesQuery, UpdateNoteBody } from '../validators/note.schemas';

export interface NoteControllerDeps {
  noteService: NoteService;
}

export interface NoteController {
  list: RequestHandler;
  get: RequestHandler<IdParams>;
  create: RequestHandler<object, unknown, CreateNoteBody>;
  update: RequestHandler<IdParams, unknown, UpdateNoteBody>;
  remove: RequestHandler<IdParams>;
}

type NoteResponse = Response<ApiSuccess<{ note: NoteRecord }>>;

/** req.user is set by requireAuth; a route without it is a wiring bug, not a client error. */
function userId(req: Pick<Request, 'user'>): string {
  if (!req.user) throw new AppError('requireAuth must run before this handler');
  return req.user.id;
}

export function createNoteController({ noteService }: NoteControllerDeps): NoteController {
  return {
    list: asyncHandler(async (req, res: Response<ApiSuccess<Page<NoteRecord>>>) => {
      // validate() has already replaced req.query with the parsed page/limit.
      const query = req.query as unknown as ListNotesQuery;
      res.json({ success: true, data: await noteService.list(userId(req), query) });
    }),

    get: asyncHandler<IdParams>(async (req, res: NoteResponse) => {
      const note = await noteService.get(userId(req), req.params.id);
      res.json({ success: true, data: { note } });
    }),

    create: asyncHandler<object, unknown, CreateNoteBody>(async (req, res: NoteResponse) => {
      const owner = userId(req);
      const note = await noteService.create(owner, req.body);
      req.log.info({ userId: owner, noteId: note.id, action: 'create' }, 'note.created');
      res.status(201).json({ success: true, data: { note } });
    }),

    update: asyncHandler<IdParams, unknown, UpdateNoteBody>(async (req, res: NoteResponse) => {
      const owner = userId(req);
      const note = await noteService.update(owner, req.params.id, req.body);
      req.log.info({ userId: owner, noteId: note.id, action: 'update' }, 'note.updated');
      res.json({ success: true, data: { note } });
    }),

    remove: asyncHandler<IdParams>(async (req, res: Response<ApiSuccess<null>>) => {
      const owner = userId(req);
      await noteService.delete(owner, req.params.id);
      req.log.info({ userId: owner, noteId: req.params.id, action: 'delete' }, 'note.deleted');
      res.json({ success: true, data: null });
    }),
  };
}
