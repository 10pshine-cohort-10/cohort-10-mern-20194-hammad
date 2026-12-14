import { Router, type RequestHandler } from 'express';
import type { NoteController } from '../controllers/note.controller';
import { validate } from '../middlewares/validate';
import { idParamsSchema } from '../validators/common.schemas';
import {
  createNoteBodySchema,
  listNotesQuerySchema,
  updateNoteBodySchema,
} from '../validators/note.schemas';

export interface NoteRouterDeps {
  controller: NoteController;
  requireAuth: RequestHandler;
}

export function createNoteRouter({ controller, requireAuth }: NoteRouterDeps): Router {
  const router = Router();

  // Every notes route needs a logged-in user.
  router.use(requireAuth);

  router.get('/', validate({ query: listNotesQuerySchema }), controller.list);
  router.post('/', validate({ body: createNoteBodySchema }), controller.create);
  router.get('/:id', validate({ params: idParamsSchema }), controller.get);
  router.patch(
    '/:id',
    validate({ params: idParamsSchema, body: updateNoteBodySchema }),
    controller.update,
  );
  router.delete('/:id', validate({ params: idParamsSchema }), controller.remove);

  return router;
}
