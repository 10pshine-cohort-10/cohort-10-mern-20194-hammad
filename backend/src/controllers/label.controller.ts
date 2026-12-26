import type { RequestHandler, Response } from 'express';
import type { LabelService } from '../services/label.service';
import type { ApiSuccess } from '../types/api';
import type { LabelRecord } from '../types/label';
import { asyncHandler } from '../utils/asyncHandler';
import { currentUserId } from '../utils/currentUserId';
import type { IdParams } from '../validators/common.schemas';
import type { LabelBody } from '../validators/label.schemas';

export interface LabelControllerDeps {
  labelService: LabelService;
}

export interface LabelController {
  list: RequestHandler;
  create: RequestHandler<object, unknown, LabelBody>;
  rename: RequestHandler<IdParams, unknown, LabelBody>;
  remove: RequestHandler<IdParams>;
}

type LabelResponse = Response<ApiSuccess<{ label: LabelRecord }>>;

/** Label names are the user's content, so they are never logged; ids are. */
export function createLabelController({ labelService }: LabelControllerDeps): LabelController {
  return {
    list: asyncHandler(async (req, res: Response<ApiSuccess<{ labels: LabelRecord[] }>>) => {
      const labels = await labelService.list(currentUserId(req));
      res.json({ success: true, data: { labels } });
    }),

    create: asyncHandler<object, unknown, LabelBody>(async (req, res: LabelResponse) => {
      const owner = currentUserId(req);
      const label = await labelService.create(owner, req.body.name);
      req.log.info({ userId: owner, labelId: label.id, action: 'create' }, 'label.created');
      res.status(201).json({ success: true, data: { label } });
    }),

    rename: asyncHandler<IdParams, unknown, LabelBody>(async (req, res: LabelResponse) => {
      const owner = currentUserId(req);
      const label = await labelService.rename(owner, req.params.id, req.body.name);
      req.log.info({ userId: owner, labelId: label.id, action: 'rename' }, 'label.renamed');
      res.json({ success: true, data: { label } });
    }),

    remove: asyncHandler<IdParams>(
      async (req, res: Response<ApiSuccess<{ notesUpdated: number }>>) => {
        const owner = currentUserId(req);
        const notesUpdated = await labelService.remove(owner, req.params.id);
        req.log.info(
          { userId: owner, labelId: req.params.id, notesUpdated, action: 'delete' },
          'label.deleted',
        );
        res.json({ success: true, data: { notesUpdated } });
      },
    ),
  };
}
