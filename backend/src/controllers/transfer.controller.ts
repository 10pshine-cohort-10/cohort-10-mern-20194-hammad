import type { RequestHandler, Response } from 'express';
import type { TransferService } from '../services/transfer.service';
import type { ApiSuccess } from '../types/api';
import type { Download, ImportResult } from '../types/transfer';
import { BadRequestError } from '../utils/AppError';
import { asyncHandler } from '../utils/asyncHandler';
import { currentUserId } from '../utils/currentUserId';
import type { IdParams } from '../validators/common.schemas';
import type { ExportQuery } from '../validators/transfer.schemas';

export interface TransferControllerDeps {
  transferService: TransferService;
}

export interface TransferController {
  exportNote: RequestHandler<IdParams>;
  exportAll: RequestHandler;
  importNotes: RequestHandler;
}

/** Sends a file to save: the name goes in Content-Disposition, its extension sets the type. */
function sendDownload(res: Response, { filename, body }: Download): void {
  res.attachment(filename).send(body);
}

export function createTransferController({
  transferService,
}: TransferControllerDeps): TransferController {
  return {
    exportNote: asyncHandler<IdParams>(async (req, res) => {
      const userId = currentUserId(req);
      // validate() has already checked the format.
      const { format } = req.query as unknown as ExportQuery;
      const file = await transferService.exportNote(userId, req.params.id, format);
      req.log.info({ userId, noteId: req.params.id, format, action: 'export' }, 'note.exported');
      sendDownload(res, file);
    }),

    exportAll: asyncHandler(async (req, res) => {
      const userId = currentUserId(req);
      const { count, ...file } = await transferService.exportAll(userId);
      req.log.info({ userId, count, action: 'export_all' }, 'notes.exported');
      sendDownload(res, file);
    }),

    importNotes: asyncHandler(async (req, res: Response<ApiSuccess<ImportResult>>) => {
      const userId = currentUserId(req);
      // uploadImport runs first and refuses a request without a file.
      if (!req.file) throw new BadRequestError('Choose a file to import', 'FILE_REQUIRED');
      const result = await transferService.importNotes(userId, req.file.buffer);
      const { imported, skipped } = result;
      req.log.info({ userId, imported, skipped, action: 'import' }, 'notes.imported');
      res.json({ success: true, data: result });
    }),
  };
}
