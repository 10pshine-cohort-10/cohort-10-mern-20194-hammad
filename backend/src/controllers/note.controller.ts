import type { RequestHandler, Response } from 'express';
import type { NoteService } from '../services/note.service';
import type { ApiSuccess } from '../types/api';
import type { DueReminders, NoteView, Page } from '../types/note';
import { asyncHandler } from '../utils/asyncHandler';
import { currentUserId } from '../utils/currentUserId';
import type { IdParams } from '../validators/common.schemas';
import type { SetNoteLabelsBody } from '../validators/label.schemas';
import type {
  ChecklistItemParams,
  ChecklistItemStateBody,
  CreateNoteBody,
  DueRemindersQuery,
  ListNotesQuery,
  PinNoteBody,
  ReminderBody,
  ReorderNotesBody,
  UpdateNoteBody,
} from '../validators/note.schemas';

export interface NoteControllerDeps {
  noteService: NoteService;
}

export interface NoteController {
  list: RequestHandler;
  get: RequestHandler<IdParams>;
  create: RequestHandler<object, unknown, CreateNoteBody>;
  update: RequestHandler<IdParams, unknown, UpdateNoteBody>;
  copy: RequestHandler<IdParams>;
  reorder: RequestHandler<object, unknown, ReorderNotesBody>;
  setLabels: RequestHandler<IdParams, unknown, SetNoteLabelsBody>;
  setChecklistItem: RequestHandler<ChecklistItemParams, unknown, ChecklistItemStateBody>;
  setReminder: RequestHandler<IdParams, unknown, ReminderBody>;
  clearReminder: RequestHandler<IdParams>;
  dueReminders: RequestHandler;
  pin: RequestHandler<IdParams, unknown, PinNoteBody>;
  archive: RequestHandler<IdParams>;
  unarchive: RequestHandler<IdParams>;
  trash: RequestHandler<IdParams>;
  restore: RequestHandler<IdParams>;
  deletePermanently: RequestHandler<IdParams>;
  emptyTrash: RequestHandler;
}

type NoteResponse = Response<ApiSuccess<{ note: NoteView }>>;

export function createNoteController({ noteService }: NoteControllerDeps): NoteController {
  return {
    list: asyncHandler(async (req, res: Response<ApiSuccess<Page<NoteView>>>) => {
      // validate() has already replaced req.query with the parsed page/limit.
      const query = req.query as unknown as ListNotesQuery;
      res.json({ success: true, data: await noteService.list(currentUserId(req), query) });
    }),

    get: asyncHandler<IdParams>(async (req, res: NoteResponse) => {
      const note = await noteService.get(currentUserId(req), req.params.id);
      res.json({ success: true, data: { note } });
    }),

    create: asyncHandler<object, unknown, CreateNoteBody>(async (req, res: NoteResponse) => {
      const owner = currentUserId(req);
      const note = await noteService.create(owner, req.body);
      req.log.info({ userId: owner, noteId: note.id, action: 'create' }, 'note.created');
      res.status(201).json({ success: true, data: { note } });
    }),

    update: asyncHandler<IdParams, unknown, UpdateNoteBody>(async (req, res: NoteResponse) => {
      const owner = currentUserId(req);
      const note = await noteService.update(owner, req.params.id, req.body);
      req.log.info({ userId: owner, noteId: note.id, action: 'update' }, 'note.updated');
      res.json({ success: true, data: { note } });
    }),

    copy: asyncHandler<IdParams>(async (req, res: NoteResponse) => {
      const owner = currentUserId(req);
      const note = await noteService.copy(owner, req.params.id);
      req.log.info(
        { userId: owner, noteId: note.id, sourceNoteId: req.params.id, action: 'copy' },
        'note.copied',
      );
      res.status(201).json({ success: true, data: { note } });
    }),

    reorder: asyncHandler<object, unknown, ReorderNotesBody>(
      async (req, res: Response<ApiSuccess<null>>) => {
        const owner = currentUserId(req);
        await noteService.reorder(owner, req.body);
        req.log.info(
          { userId: owner, count: req.body.length, action: 'reorder' },
          'notes.reordered',
        );
        res.json({ success: true, data: null });
      },
    ),

    setLabels: asyncHandler<IdParams, unknown, SetNoteLabelsBody>(
      async (req, res: NoteResponse) => {
        const owner = currentUserId(req);
        const note = await noteService.setLabels(owner, req.params.id, req.body.labelIds);
        req.log.info(
          { userId: owner, noteId: note.id, count: note.labels.length, action: 'set_labels' },
          'note.labels_set',
        );
        res.json({ success: true, data: { note } });
      },
    ),

    setChecklistItem: asyncHandler<ChecklistItemParams, unknown, ChecklistItemStateBody>(
      async (req, res: NoteResponse) => {
        const owner = currentUserId(req);
        const { id, itemId } = req.params;
        const { isChecked } = req.body;
        const note = await noteService.setChecklistItem(owner, id, itemId, isChecked);
        // The item's text is note content, so only its id is logged.
        req.log.info(
          { userId: owner, noteId: note.id, itemId, action: isChecked ? 'check' : 'uncheck' },
          'note.checklist_item_set',
        );
        res.json({ success: true, data: { note } });
      },
    ),

    setReminder: asyncHandler<IdParams, unknown, ReminderBody>(async (req, res: NoteResponse) => {
      const owner = currentUserId(req);
      const note = await noteService.setReminder(owner, req.params.id, req.body.reminderAt);
      req.log.info({ userId: owner, noteId: note.id, action: 'set_reminder' }, 'note.reminder_set');
      res.json({ success: true, data: { note } });
    }),

    clearReminder: asyncHandler<IdParams>(async (req, res: NoteResponse) => {
      const owner = currentUserId(req);
      const note = await noteService.clearReminder(owner, req.params.id);
      req.log.info(
        { userId: owner, noteId: note.id, action: 'clear_reminder' },
        'note.reminder_cleared',
      );
      res.json({ success: true, data: { note } });
    }),

    // Asked by the app itself (on connecting and on reminder:due), so it isn't an activity.
    dueReminders: asyncHandler(async (req, res: Response<ApiSuccess<DueReminders>>) => {
      const { since } = req.query as unknown as DueRemindersQuery;
      res.json({ success: true, data: await noteService.dueReminders(currentUserId(req), since) });
    }),

    pin: asyncHandler<IdParams, unknown, PinNoteBody>(async (req, res: NoteResponse) => {
      const owner = currentUserId(req);
      const note = await noteService.setPinned(owner, req.params.id, req.body.isPinned);
      const [action, event] = note.isPinned ? ['pin', 'note.pinned'] : ['unpin', 'note.unpinned'];
      req.log.info({ userId: owner, noteId: note.id, action }, event);
      res.json({ success: true, data: { note } });
    }),

    archive: asyncHandler<IdParams>(async (req, res: NoteResponse) => {
      const owner = currentUserId(req);
      const note = await noteService.archive(owner, req.params.id);
      req.log.info({ userId: owner, noteId: note.id, action: 'archive' }, 'note.archived');
      res.json({ success: true, data: { note } });
    }),

    unarchive: asyncHandler<IdParams>(async (req, res: NoteResponse) => {
      const owner = currentUserId(req);
      const note = await noteService.unarchive(owner, req.params.id);
      req.log.info({ userId: owner, noteId: note.id, action: 'unarchive' }, 'note.unarchived');
      res.json({ success: true, data: { note } });
    }),

    trash: asyncHandler<IdParams>(async (req, res: Response<ApiSuccess<null>>) => {
      const owner = currentUserId(req);
      await noteService.trash(owner, req.params.id);
      req.log.info({ userId: owner, noteId: req.params.id, action: 'trash' }, 'note.trashed');
      res.json({ success: true, data: null });
    }),

    restore: asyncHandler<IdParams>(async (req, res: NoteResponse) => {
      const owner = currentUserId(req);
      const note = await noteService.restore(owner, req.params.id);
      req.log.info({ userId: owner, noteId: note.id, action: 'restore' }, 'note.restored');
      res.json({ success: true, data: { note } });
    }),

    deletePermanently: asyncHandler<IdParams>(async (req, res: Response<ApiSuccess<null>>) => {
      const owner = currentUserId(req);
      await noteService.deletePermanently(owner, req.params.id);
      req.log.info({ userId: owner, noteId: req.params.id, action: 'delete' }, 'note.deleted');
      res.json({ success: true, data: null });
    }),

    emptyTrash: asyncHandler(async (req, res: Response<ApiSuccess<{ deletedCount: number }>>) => {
      const owner = currentUserId(req);
      const deletedCount = await noteService.emptyTrash(owner);
      req.log.info({ userId: owner, deletedCount, action: 'empty-trash' }, 'trash.emptied');
      res.json({ success: true, data: { deletedCount } });
    }),
  };
}
