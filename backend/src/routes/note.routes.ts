import { Router, type RequestHandler } from 'express';
import type { NoteController } from '../controllers/note.controller';
import type { TransferController } from '../controllers/transfer.controller';
import type { UploadController } from '../controllers/upload.controller';
import { uploadAttachment, uploadImport } from '../middlewares/uploadFile';
import { validate } from '../middlewares/validate';
import { clientContext } from '../utils/clientContext';
import { idParamsSchema } from '../validators/common.schemas';
import { setNoteLabelsBodySchema } from '../validators/label.schemas';
import {
  attachmentParamsSchema,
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
  uploadController: UploadController;
  requireAuth: RequestHandler;
}

export function createNoteRouter({
  controller,
  transferController,
  uploadController,
  requireAuth,
}: NoteRouterDeps): Router {
  const router = Router();
  const withId = validate({ params: idParamsSchema });

  // Every notes route needs a logged-in user.
  router.use(requireAuth);

  /**
   * @openapi
   * /notes:
   *   get:
   *     tags: [Notes]
   *     summary: Your notes, one page at a time
   *     parameters:
   *       - $ref: '#/components/parameters/view'
   *       - $ref: '#/components/parameters/page'
   *       - $ref: '#/components/parameters/limit'
   *       - $ref: '#/components/parameters/q'
   *       - $ref: '#/components/parameters/type'
   *       - $ref: '#/components/parameters/color'
   *       - $ref: '#/components/parameters/label'
   *       - $ref: '#/components/parameters/sort'
   *       - $ref: '#/components/parameters/order'
   *     responses:
   *       '200': { $ref: '#/components/responses/Notes' }
   *       '400': { $ref: '#/components/responses/Invalid' }
   *       '401': { $ref: '#/components/responses/Unauthorized' }
   *       '429': { $ref: '#/components/responses/TooManyRequests' }
   */
  router.get('/', validate({ query: listNotesQuerySchema }), controller.list);

  /**
   * @openapi
   * /notes:
   *   post:
   *     tags: [Notes]
   *     summary: Create a note
   *     description: >-
   *       A text note uses `content` (HTML, sanitized), a checklist note `checklist`.
   *     requestBody:
   *       required: true
   *       content:
   *         application/json:
   *           schema: { $ref: '#/components/schemas/CreateNoteBody' }
   *           example: { title: Trip to Hunza, content: '<p>Book the <strong>hotel</strong></p>' }
   *     responses:
   *       '201': { $ref: '#/components/responses/Note' }
   *       '400': { $ref: '#/components/responses/InvalidNote' }
   *       '401': { $ref: '#/components/responses/Unauthorized' }
   *       '404': { $ref: '#/components/responses/NoteOrLabelNotFound' }
   *       '429': { $ref: '#/components/responses/TooManyRequests' }
   */
  router.post('/', validate({ body: createNoteBodySchema }), controller.create);

  /**
   * @openapi
   * /notes/trash:
   *   delete:
   *     tags: [Notes]
   *     summary: Delete everything in the trash for good
   *     responses:
   *       '200': { $ref: '#/components/responses/TrashEmptied' }
   *       '401': { $ref: '#/components/responses/Unauthorized' }
   *       '429': { $ref: '#/components/responses/TooManyRequests' }
   */
  // Before '/:id', which would take "trash" for an id.
  router.delete('/trash', controller.emptyTrash);

  /**
   * @openapi
   * /notes/reorder:
   *   patch:
   *     tags: [Notes]
   *     summary: Save a manual order
   *     description: >-
   *       Changes nothing if any id is not one of your notes.
   *     requestBody:
   *       required: true
   *       content:
   *         application/json:
   *           schema: { $ref: '#/components/schemas/ReorderNotesBody' }
   *     responses:
   *       '200': { $ref: '#/components/responses/Done' }
   *       '400': { $ref: '#/components/responses/Invalid' }
   *       '401': { $ref: '#/components/responses/Unauthorized' }
   *       '404': { $ref: '#/components/responses/NoteNotFound' }
   *       '429': { $ref: '#/components/responses/TooManyRequests' }
   */
  router.patch('/reorder', validate({ body: reorderNotesBodySchema }), controller.reorder);

  /**
   * @openapi
   * /notes/reminders/due:
   *   get:
   *     tags: [Notes]
   *     summary: Reminders that fell due since the last check
   *     parameters:
   *       - $ref: '#/components/parameters/since'
   *     responses:
   *       '200': { $ref: '#/components/responses/DueReminders' }
   *       '400': { $ref: '#/components/responses/Invalid' }
   *       '401': { $ref: '#/components/responses/Unauthorized' }
   *       '429': { $ref: '#/components/responses/TooManyRequests' }
   */
  router.get(
    '/reminders/due',
    validate({ query: dueRemindersQuerySchema }),
    controller.dueReminders,
  );

  /**
   * @openapi
   * /notes/export:
   *   get:
   *     tags: [Notes]
   *     summary: Download all your notes
   *     responses:
   *       '200':
   *         description: A file to save (Content-Disposition has its name)
   *         content:
   *           application/json: { schema: { $ref: '#/components/schemas/ExportFile' } }
   *       '401': { $ref: '#/components/responses/Unauthorized' }
   *       '429': { $ref: '#/components/responses/TooManyRequests' }
   */
  router.get('/export', transferController.exportAll);

  /**
   * @openapi
   * /notes/import:
   *   post:
   *     tags: [Notes]
   *     summary: Import a file exported from Inkwell
   *     description: >-
   *       One .json file of up to 2 MB. Notes that are not valid are left out.
   *     requestBody:
   *       required: true
   *       content:
   *         multipart/form-data:
   *           schema:
   *             type: object
   *             required: [file]
   *             properties:
   *               file: { type: string, format: binary }
   *     responses:
   *       '200': { $ref: '#/components/responses/Imported' }
   *       '400': { $ref: '#/components/responses/InvalidImport' }
   *       '401': { $ref: '#/components/responses/Unauthorized' }
   *       '413': { $ref: '#/components/responses/FileTooLarge' }
   *       '429': { $ref: '#/components/responses/TooManyRequests' }
   */
  // clientContext again: reading the upload loses the first one.
  router.post('/import', uploadImport, clientContext, transferController.importNotes);

  /**
   * @openapi
   * /notes/{id}:
   *   get:
   *     tags: [Notes]
   *     summary: One note
   *     parameters:
   *       - $ref: '#/components/parameters/id'
   *     responses:
   *       '200': { $ref: '#/components/responses/Note' }
   *       '400': { $ref: '#/components/responses/Invalid' }
   *       '401': { $ref: '#/components/responses/Unauthorized' }
   *       '404': { $ref: '#/components/responses/NoteNotFound' }
   *       '429': { $ref: '#/components/responses/TooManyRequests' }
   */
  router.get('/:id', withId, controller.get);

  /**
   * @openapi
   * /notes/{id}/export:
   *   get:
   *     tags: [Notes]
   *     summary: Download one note
   *     parameters:
   *       - $ref: '#/components/parameters/id'
   *       - $ref: '#/components/parameters/format'
   *     responses:
   *       '200':
   *         description: A file to save (Content-Disposition has its name)
   *         content:
   *           text/plain: { schema: { type: string } }
   *           text/markdown: { schema: { type: string } }
   *           application/json: { schema: { $ref: '#/components/schemas/ExportFile' } }
   *       '400': { $ref: '#/components/responses/Invalid' }
   *       '401': { $ref: '#/components/responses/Unauthorized' }
   *       '404': { $ref: '#/components/responses/NoteNotFound' }
   *       '429': { $ref: '#/components/responses/TooManyRequests' }
   */
  router.get(
    '/:id/export',
    validate({ params: idParamsSchema, query: exportQuerySchema }),
    transferController.exportNote,
  );

  /**
   * @openapi
   * /notes/{id}:
   *   patch:
   *     tags: [Notes]
   *     summary: Change a note
   *     description: >-
   *       At least one field. Changing only `type` converts the note.
   *     parameters:
   *       - $ref: '#/components/parameters/id'
   *     requestBody:
   *       required: true
   *       content:
   *         application/json:
   *           schema: { $ref: '#/components/schemas/UpdateNoteBody' }
   *           example: { color: teal }
   *     responses:
   *       '200': { $ref: '#/components/responses/Note' }
   *       '400': { $ref: '#/components/responses/InvalidNote' }
   *       '401': { $ref: '#/components/responses/Unauthorized' }
   *       '404': { $ref: '#/components/responses/NoteNotFound' }
   *       '409': { $ref: '#/components/responses/NoteInTrash' }
   *       '429': { $ref: '#/components/responses/TooManyRequests' }
   */
  router.patch(
    '/:id',
    validate({ params: idParamsSchema, body: updateNoteBodySchema }),
    controller.update,
  );

  /**
   * @openapi
   * /notes/{id}:
   *   delete:
   *     tags: [Notes]
   *     summary: Move a note to the trash
   *     parameters:
   *       - $ref: '#/components/parameters/id'
   *     responses:
   *       '200': { $ref: '#/components/responses/Done' }
   *       '400': { $ref: '#/components/responses/Invalid' }
   *       '401': { $ref: '#/components/responses/Unauthorized' }
   *       '404': { $ref: '#/components/responses/NoteNotFound' }
   *       '429': { $ref: '#/components/responses/TooManyRequests' }
   */
  router.delete('/:id', withId, controller.trash);

  /**
   * @openapi
   * /notes/{id}/pin:
   *   patch:
   *     tags: [Notes]
   *     summary: Pin or unpin a note
   *     description: >-
   *       Pinning also takes it out of the archive.
   *     parameters:
   *       - $ref: '#/components/parameters/id'
   *     requestBody:
   *       required: true
   *       content:
   *         application/json:
   *           schema: { $ref: '#/components/schemas/PinNoteBody' }
   *     responses:
   *       '200': { $ref: '#/components/responses/Note' }
   *       '400': { $ref: '#/components/responses/Invalid' }
   *       '401': { $ref: '#/components/responses/Unauthorized' }
   *       '404': { $ref: '#/components/responses/NoteNotFound' }
   *       '409': { $ref: '#/components/responses/NoteInTrash' }
   *       '429': { $ref: '#/components/responses/TooManyRequests' }
   */
  router.patch(
    '/:id/pin',
    validate({ params: idParamsSchema, body: pinNoteBodySchema }),
    controller.pin,
  );

  /**
   * @openapi
   * /notes/{id}/copy:
   *   post:
   *     tags: [Notes]
   *     summary: Copy a note
   *     parameters:
   *       - $ref: '#/components/parameters/id'
   *     responses:
   *       '201': { $ref: '#/components/responses/Note' }
   *       '400': { $ref: '#/components/responses/Invalid' }
   *       '401': { $ref: '#/components/responses/Unauthorized' }
   *       '404': { $ref: '#/components/responses/NoteNotFound' }
   *       '409': { $ref: '#/components/responses/NoteInTrash' }
   *       '429': { $ref: '#/components/responses/TooManyRequests' }
   */
  router.post('/:id/copy', withId, controller.copy);

  /**
   * @openapi
   * /notes/{id}/checklist/{itemId}:
   *   patch:
   *     tags: [Notes]
   *     summary: Tick or untick a checklist item
   *     parameters:
   *       - $ref: '#/components/parameters/id'
   *       - $ref: '#/components/parameters/itemId'
   *     requestBody:
   *       required: true
   *       content:
   *         application/json:
   *           schema: { $ref: '#/components/schemas/ChecklistItemStateBody' }
   *     responses:
   *       '200': { $ref: '#/components/responses/Note' }
   *       '400': { $ref: '#/components/responses/Invalid' }
   *       '401': { $ref: '#/components/responses/Unauthorized' }
   *       '404': { $ref: '#/components/responses/NoteOrItemNotFound' }
   *       '409': { $ref: '#/components/responses/NoteInTrash' }
   *       '429': { $ref: '#/components/responses/TooManyRequests' }
   */
  router.patch(
    '/:id/checklist/:itemId',
    validate({ params: checklistItemParamsSchema, body: checklistItemStateBodySchema }),
    controller.setChecklistItem,
  );

  /**
   * @openapi
   * /notes/{id}/labels:
   *   put:
   *     tags: [Notes]
   *     summary: Replace a note's labels
   *     parameters:
   *       - $ref: '#/components/parameters/id'
   *     requestBody:
   *       required: true
   *       content:
   *         application/json:
   *           schema: { $ref: '#/components/schemas/SetNoteLabelsBody' }
   *     responses:
   *       '200': { $ref: '#/components/responses/Note' }
   *       '400': { $ref: '#/components/responses/Invalid' }
   *       '401': { $ref: '#/components/responses/Unauthorized' }
   *       '404': { $ref: '#/components/responses/NoteOrLabelNotFound' }
   *       '409': { $ref: '#/components/responses/NoteInTrash' }
   *       '429': { $ref: '#/components/responses/TooManyRequests' }
   */
  router.put(
    '/:id/labels',
    validate({ params: idParamsSchema, body: setNoteLabelsBodySchema }),
    controller.setLabels,
  );

  /**
   * @openapi
   * /notes/{id}/reminder:
   *   put:
   *     tags: [Notes]
   *     summary: Set a reminder
   *     description: >-
   *       A future time, with a time zone.
   *     parameters:
   *       - $ref: '#/components/parameters/id'
   *     requestBody:
   *       required: true
   *       content:
   *         application/json:
   *           schema: { $ref: '#/components/schemas/ReminderBody' }
   *     responses:
   *       '200': { $ref: '#/components/responses/Note' }
   *       '400': { $ref: '#/components/responses/InvalidReminder' }
   *       '401': { $ref: '#/components/responses/Unauthorized' }
   *       '404': { $ref: '#/components/responses/NoteNotFound' }
   *       '409': { $ref: '#/components/responses/NoteInTrash' }
   *       '429': { $ref: '#/components/responses/TooManyRequests' }
   */
  router.put(
    '/:id/reminder',
    validate({ params: idParamsSchema, body: reminderBodySchema }),
    controller.setReminder,
  );

  /**
   * @openapi
   * /notes/{id}/reminder:
   *   delete:
   *     tags: [Notes]
   *     summary: Remove the reminder
   *     parameters:
   *       - $ref: '#/components/parameters/id'
   *     responses:
   *       '200': { $ref: '#/components/responses/Note' }
   *       '400': { $ref: '#/components/responses/Invalid' }
   *       '401': { $ref: '#/components/responses/Unauthorized' }
   *       '404': { $ref: '#/components/responses/NoteNotFound' }
   *       '409': { $ref: '#/components/responses/NoteInTrash' }
   *       '429': { $ref: '#/components/responses/TooManyRequests' }
   */
  router.delete('/:id/reminder', withId, controller.clearReminder);

  /**
   * @openapi
   * /notes/{id}/archive:
   *   patch:
   *     tags: [Notes]
   *     summary: Archive a note, which unpins it
   *     parameters:
   *       - $ref: '#/components/parameters/id'
   *     responses:
   *       '200': { $ref: '#/components/responses/Note' }
   *       '400': { $ref: '#/components/responses/Invalid' }
   *       '401': { $ref: '#/components/responses/Unauthorized' }
   *       '404': { $ref: '#/components/responses/NoteNotFound' }
   *       '409': { $ref: '#/components/responses/NoteInTrash' }
   *       '429': { $ref: '#/components/responses/TooManyRequests' }
   */
  router.patch('/:id/archive', withId, controller.archive);

  /**
   * @openapi
   * /notes/{id}/unarchive:
   *   patch:
   *     tags: [Notes]
   *     summary: Take a note out of the archive
   *     parameters:
   *       - $ref: '#/components/parameters/id'
   *     responses:
   *       '200': { $ref: '#/components/responses/Note' }
   *       '400': { $ref: '#/components/responses/Invalid' }
   *       '401': { $ref: '#/components/responses/Unauthorized' }
   *       '404': { $ref: '#/components/responses/NoteNotFound' }
   *       '409': { $ref: '#/components/responses/NoteInTrash' }
   *       '429': { $ref: '#/components/responses/TooManyRequests' }
   */
  router.patch('/:id/unarchive', withId, controller.unarchive);

  /**
   * @openapi
   * /notes/{id}/restore:
   *   patch:
   *     tags: [Notes]
   *     summary: Take a note out of the trash
   *     parameters:
   *       - $ref: '#/components/parameters/id'
   *     responses:
   *       '200': { $ref: '#/components/responses/Note' }
   *       '400': { $ref: '#/components/responses/Invalid' }
   *       '401': { $ref: '#/components/responses/Unauthorized' }
   *       '404': { $ref: '#/components/responses/NoteNotFound' }
   *       '409': { $ref: '#/components/responses/NoteNotInTrash' }
   *       '429': { $ref: '#/components/responses/TooManyRequests' }
   */
  router.patch('/:id/restore', withId, controller.restore);

  /**
   * @openapi
   * /notes/{id}/permanent:
   *   delete:
   *     tags: [Notes]
   *     summary: Delete a note in the trash for good
   *     parameters:
   *       - $ref: '#/components/parameters/id'
   *     responses:
   *       '200': { $ref: '#/components/responses/Done' }
   *       '400': { $ref: '#/components/responses/Invalid' }
   *       '401': { $ref: '#/components/responses/Unauthorized' }
   *       '404': { $ref: '#/components/responses/NoteNotFound' }
   *       '409': { $ref: '#/components/responses/NoteNotInTrash' }
   *       '429': { $ref: '#/components/responses/TooManyRequests' }
   */
  router.delete('/:id/permanent', withId, controller.deletePermanently);

  /**
   * @openapi
   * /notes/{id}/attachments:
   *   post:
   *     tags: [Notes]
   *     summary: Attach a picture or a document
   *     description: >-
   *       JPG, PNG, WebP or GIF up to 5 MB; PDF, TXT or DOCX up to 10 MB; five a note.
   *     parameters:
   *       - $ref: '#/components/parameters/id'
   *     requestBody:
   *       required: true
   *       content:
   *         multipart/form-data:
   *           schema:
   *             type: object
   *             required: [file]
   *             properties:
   *               file: { type: string, format: binary }
   *     responses:
   *       '201': { $ref: '#/components/responses/Note' }
   *       '400': { $ref: '#/components/responses/InvalidFile' }
   *       '401': { $ref: '#/components/responses/Unauthorized' }
   *       '404': { $ref: '#/components/responses/NoteNotFound' }
   *       '409': { $ref: '#/components/responses/NoRoomForFile' }
   *       '413': { $ref: '#/components/responses/FileTooLarge' }
   *       '429': { $ref: '#/components/responses/TooManyRequests' }
   *       '502': { $ref: '#/components/responses/UploadFailed' }
   *       '503': { $ref: '#/components/responses/UploadsUnavailable' }
   */
  router.post(
    '/:id/attachments',
    withId,
    uploadAttachment,
    clientContext,
    uploadController.addAttachment,
  );

  /**
   * @openapi
   * /notes/{id}/attachments/{attId}:
   *   delete:
   *     tags: [Notes]
   *     summary: Remove an attachment and delete its file
   *     parameters:
   *       - $ref: '#/components/parameters/id'
   *       - $ref: '#/components/parameters/attId'
   *     responses:
   *       '200': { $ref: '#/components/responses/Note' }
   *       '400': { $ref: '#/components/responses/Invalid' }
   *       '401': { $ref: '#/components/responses/Unauthorized' }
   *       '404': { $ref: '#/components/responses/NoteOrAttachmentNotFound' }
   *       '409': { $ref: '#/components/responses/NoteInTrash' }
   *       '429': { $ref: '#/components/responses/TooManyRequests' }
   */
  router.delete(
    '/:id/attachments/:attId',
    validate({ params: attachmentParamsSchema }),
    uploadController.removeAttachment,
  );

  return router;
}
