import type { RequestHandler } from 'express';
import multer, { memoryStorage, MulterError } from 'multer';
import { AppError, BadRequestError } from '../utils/AppError';

/** The largest import file. Keep in step with the frontend's utils/download.ts. */
export const MAX_IMPORT_BYTES = 2 * 1024 * 1024;

function fileError(message: string, code: string, statusCode = 400): AppError {
  return new AppError(message, statusCode, code, [{ field: 'file', location: 'body', message }]);
}

const readFile = multer({
  // Never written to disk: it is parsed and thrown away.
  storage: memoryStorage(),
  limits: { fileSize: MAX_IMPORT_BYTES, files: 1, fields: 0 },
  fileFilter: (_req, file, done) => {
    if (/\.json$/i.test(file.originalname)) done(null, true);
    else done(fileError('Choose a .json file', 'INVALID_FILE_TYPE'));
  },
}).single('file');

/** Reads the multipart field "file" (one .json file, up to 2 MB) into req.file. */
export const uploadImport: RequestHandler = (req, res, next) => {
  void readFile(req, res, (err: unknown) => {
    if (err instanceof AppError) next(err);
    else if (err instanceof MulterError && err.code === 'LIMIT_FILE_SIZE') {
      next(fileError('The file is larger than 2 MB', 'FILE_TOO_LARGE', 413));
    } else if (err) {
      // Everything else multer reports is a malformed upload: wrong field, cut off...
      next(new BadRequestError('The upload could not be read', 'INVALID_UPLOAD'));
    } else if (!req.file) next(fileError('Choose a file to import', 'FILE_REQUIRED'));
    else next();
  });
};
