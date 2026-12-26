import type { AttachmentKind } from '../models/note.model';
import { AppError, BadRequestError } from './AppError';

const MB = 1024 * 1024;
export const MAX_IMAGE_BYTES = 5 * MB;
export const MAX_FILE_BYTES = 10 * MB;
const MAX_NAME_LENGTH = 200;

interface FileType {
  kind: AttachmentKind;
  mimeType: string;
  /** Whether the content looks like this type, whatever the file is called. */
  matches: (content: Buffer) => boolean;
}

const startsWith =
  (bytes: string, at = 0) =>
  (content: Buffer): boolean =>
    content.subarray(at, at + bytes.length).equals(Buffer.from(bytes, 'latin1'));

const JPEG: FileType = {
  kind: 'image',
  mimeType: 'image/jpeg',
  matches: startsWith('\xff\xd8\xff'),
};

/** The files that can be uploaded, by extension. Keep in step with the frontend's. */
const FILE_TYPES: Record<string, FileType> = {
  jpg: JPEG,
  jpeg: JPEG,
  png: { kind: 'image', mimeType: 'image/png', matches: startsWith('\x89PNG\r\n\x1a\n') },
  gif: { kind: 'image', mimeType: 'image/gif', matches: startsWith('GIF8') },
  webp: {
    kind: 'image',
    mimeType: 'image/webp',
    matches: (content) => startsWith('RIFF')(content) && startsWith('WEBP', 8)(content),
  },
  pdf: { kind: 'file', mimeType: 'application/pdf', matches: startsWith('%PDF-') },
  docx: {
    kind: 'file',
    mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    // A zip file.
    matches: startsWith('PK\x03\x04'),
  },
  // Text has no signature, but binary files nearly always have a zero byte.
  txt: { kind: 'file', mimeType: 'text/plain', matches: (content) => !content.includes(0) },
};

export const FILE_EXTENSIONS: string[] = Object.keys(FILE_TYPES);
export const IMAGE_EXTENSIONS: string[] = FILE_EXTENSIONS.filter(
  (extension) => FILE_TYPES[extension]?.kind === 'image',
);

export function extensionOf(name: string): string {
  return /\.([^.]+)$/.exec(name)?.[1]?.toLowerCase() ?? '';
}

export function fileError(message: string, code: string, statusCode = 400): AppError {
  return new AppError(message, statusCode, code, [{ field: 'file', location: 'body', message }]);
}

/** Without control characters or a path, and not too long; the extension stays. */
function cleanName(name: string, extension: string): string {
  const plain = name
    .replace(/^.*[\\/]/, '')
    .replace(/\p{C}/gu, '')
    .trim();
  const base = plain.slice(0, -(extension.length + 1)).slice(0, MAX_NAME_LENGTH) || 'file';
  return `${base}.${extension}`;
}

/** The part of a file read by multer that is used. */
export interface UploadedFile {
  originalname: string;
  mimetype: string;
  buffer: Buffer;
}

export interface CheckedFile {
  kind: AttachmentKind;
  mimeType: string;
  name: string;
  extension: string;
  content: Buffer;
}

/** Refuses a file whose extension, declared type, content or size isn't allowed. */
export function checkFile({ originalname, mimetype, buffer }: UploadedFile): CheckedFile {
  const extension = extensionOf(originalname);
  const type = Object.hasOwn(FILE_TYPES, extension) ? FILE_TYPES[extension] : undefined;
  // Browsers send octet-stream for a type the computer doesn't know, such as docx without Word.
  const declared = mimetype === 'application/octet-stream' || mimetype === type?.mimeType;
  if (!type || !declared || !type.matches(buffer)) {
    throw fileError(
      'Choose a JPG, PNG, WebP, GIF, PDF, TXT or DOCX file that matches its name',
      'INVALID_FILE_TYPE',
    );
  }
  if (buffer.length === 0) throw new BadRequestError('The file is empty', 'INVALID_FILE');
  if (type.kind === 'image' && buffer.length > MAX_IMAGE_BYTES) {
    throw fileError('A picture can be at most 5 MB', 'FILE_TOO_LARGE', 413);
  }
  return {
    kind: type.kind,
    mimeType: type.mimeType,
    name: cleanName(originalname, extension),
    extension,
    content: buffer,
  };
}
