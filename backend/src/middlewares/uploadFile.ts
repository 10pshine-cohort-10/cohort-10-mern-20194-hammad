import type { RequestHandler } from 'express';
import multer, { memoryStorage, MulterError } from 'multer';
import { AppError, BadRequestError } from '../utils/AppError';
import {
  extensionOf,
  FILE_EXTENSIONS,
  fileError,
  IMAGE_EXTENSIONS,
  MAX_FILE_BYTES,
  MAX_IMAGE_BYTES,
} from '../utils/fileTypes';

export interface FileUploadOptions {
  maxBytes: number;
  extensions: readonly string[];
  /** Answers for a file that is too large, of another type, or not there. */
  messages: { tooLarge: string; wrongType: string; missing: string };
}

/** Reads the multipart field "file" (one file, kept in memory) into req.file. */
export function createFileUpload({
  maxBytes,
  extensions,
  messages,
}: FileUploadOptions): RequestHandler {
  const readFile = multer({
    // Never written to the server's disk.
    storage: memoryStorage(),
    limits: { fileSize: maxBytes, files: 1, fields: 0 },
    // Browsers send names in UTF-8.
    defParamCharset: 'utf8',
    fileFilter: (_req, file, done) => {
      if (extensions.includes(extensionOf(file.originalname))) done(null, true);
      else done(fileError(messages.wrongType, 'INVALID_FILE_TYPE'));
    },
  }).single('file');

  return (req, res, next) => {
    void readFile(req, res, (err: unknown) => {
      if (err instanceof AppError) next(err);
      else if (err instanceof MulterError && err.code === 'LIMIT_FILE_SIZE') {
        next(fileError(messages.tooLarge, 'FILE_TOO_LARGE', 413));
      } else if (err) {
        // Everything else multer reports is a malformed upload: wrong field, cut off...
        next(new BadRequestError('The upload could not be read', 'INVALID_UPLOAD'));
      } else if (!req.file) next(fileError(messages.missing, 'FILE_REQUIRED'));
      else next();
    });
  };
}

/** The largest import file. Keep in step with the frontend's utils/download.ts. */
export const MAX_IMPORT_BYTES = 2 * 1024 * 1024;

/** One .json file, up to 2 MB. */
export const uploadImport = createFileUpload({
  maxBytes: MAX_IMPORT_BYTES,
  extensions: ['json'],
  messages: {
    tooLarge: 'The file is larger than 2 MB',
    wrongType: 'Choose a .json file',
    missing: 'Choose a file to import',
  },
});

/** A picture or document for a note. checkFile() looks at its content afterwards. */
export const uploadAttachment = createFileUpload({
  maxBytes: MAX_FILE_BYTES,
  extensions: FILE_EXTENSIONS,
  messages: {
    tooLarge: 'A file can be at most 10 MB',
    wrongType: 'Choose a JPG, PNG, WebP, GIF, PDF, TXT or DOCX file',
    missing: 'Choose a file to attach',
  },
});

export const uploadAvatar = createFileUpload({
  maxBytes: MAX_IMAGE_BYTES,
  extensions: IMAGE_EXTENSIONS,
  messages: {
    tooLarge: 'A picture can be at most 5 MB',
    wrongType: 'Choose a JPG, PNG, WebP or GIF picture',
    missing: 'Choose a picture',
  },
});
