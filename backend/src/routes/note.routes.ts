import { Router, type RequestHandler } from 'express';
import type { NoteController } from '../controllers/note.controller';
import type { TransferController } from '../controllers/transfer.controller';
import { uploadImport } from '../middlewares/uploadImport';
import { validate } from '../middlewares/validate';
import { clientContext } from '../utils/clientContext';
import { idParamsSchema } from '../validators/common.schemas';
import { setNoteLabelsBodySchema } from '../validators/label.schemas';
import {
  checklistItemParamsSchema,
  checklistItemStateBodySchema,
  createNoteBodySchema,
  dueRemindersQuerySchema,
  listNotesQuerySchema,
  pinNoteBodySchema,
  reminderBodySchema,
  reorderNotesBodySchema,
  updateNoteBodySchema,
} from '../validators/note.schemas';
import { exportQuerySchema } from '../validators/transfer.schemas';

export interface NoteRouterDeps {
  controller: NoteController;
  transferController: TransferController;
  requireAuth: RequestHandler;
}

export function createNoteRouter({
  controller,
  transferController,
  requireAuth,
}: NoteRouterDeps): Router {
  const router = Router();
  const withId = validate({ params: idParamsSchema });

  // Every notes route needs a logged-in user.
  router.use(requireAuth);

  router.get('/', validate({ query: listNotesQuerySchema }), controller.list);
  router.post('/', validate({ body: createNoteBodySchema }), controller.create);
  // Before '/:id', which would take "trash" for an id.
  router.delete('/trash', controller.emptyTrash);
  router.patch('/reorder', validate({ body: reorderNotesBodySchema }), controller.reorder);
  router.get(
    '/reminders/due',
    validate({ query: dueRemindersQuerySchema }),
    controller.dueReminders,
  );
  router.get('/export', transferController.exportAll);
  // clientContext again: reading the upload loses the first one.
  router.post('/import', uploadImport, clientContext, transferController.importNotes);

  router.get('/:id', withId, controller.get);
  router.get(
    '/:id/export',
    validate({ params: idParamsSchema, query: exportQuerySchema }),
    transferController.exportNote,
  );
  router.patch(
    '/:id',
    validate({ params: idParamsSchema, body: updateNoteBodySchema }),
    controller.update,
  );
  router.delete('/:id', withId, controller.trash);

  router.patch(
    '/:id/pin',
    validate({ params: idParamsSchema, body: pinNoteBodySchema }),
    controller.pin,
  );
  router.post('/:id/copy', withId, controller.copy);
  router.patch(
    '/:id/checklist/:itemId',
    validate({ params: checklistItemParamsSchema, body: checklistItemStateBodySchema }),
    controller.setChecklistItem,
  );
  router.put(
    '/:id/labels',
    validate({ params: idParamsSchema, body: setNoteLabelsBodySchema }),
    controller.setLabels,
  );
  router.put(
    '/:id/reminder',
    validate({ params: idParamsSchema, body: reminderBodySchema }),
    controller.setReminder,
  );
  router.delete('/:id/reminder', withId, controller.clearReminder);
  router.patch('/:id/archive', withId, controller.archive);
  router.patch('/:id/unarchive', withId, controller.unarchive);
  router.patch('/:id/restore', withId, controller.restore);
  router.delete('/:id/permanent', withId, controller.deletePermanently);

  return router;
}
