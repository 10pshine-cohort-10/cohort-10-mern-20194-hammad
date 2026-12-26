import { v2 as cloudinary, type UploadApiOptions } from 'cloudinary';
import type { Logger } from 'pino';
import type { AttachmentKind } from '../models/note.model';
import { AppError, BadRequestError } from '../utils/AppError';
import type { Env } from './env';

/** What is needed to delete an uploaded file. */
export interface StoredFile {
  publicId: string;
  kind: AttachmentKind;
}

export interface FileStorage {
  /** Rejects with 503 UPLOADS_UNAVAILABLE without settings, 502 UPLOAD_FAILED if it fails. */
  upload(content: Buffer, file: StoredFile, options?: UploadOptions): Promise<{ url: string }>;
  /** Never rejects: a file that can't be deleted is logged. */
  remove(files: readonly StoredFile[]): Promise<void>;
}

export interface UploadOptions {
  /** Crop a picture to a square of this many pixels before keeping it. */
  square?: number;
}

/** What services that only delete files need. */
export type FileRemover = Pick<FileStorage, 'remove'>;

/** Deletes nothing: for tests and scripts. */
export const noFiles: FileRemover = { remove: () => Promise.resolve() };

/** The part of Cloudinary's SDK that is used, so tests can pass a fake. */
export interface CloudinaryApi {
  upload(content: Buffer, options: UploadApiOptions): Promise<{ secure_url: string }>;
  destroy(publicId: string, options: Record<string, unknown>): Promise<{ result: string }>;
}

const UPLOAD_TIMEOUT_MS = 60_000;
/** How many files are deleted at the same time. */
const REMOVE_BATCH = 5;

const cloudinaryApi: CloudinaryApi = {
  upload: (content, options) =>
    new Promise((resolve, reject) => {
      cloudinary.uploader
        .upload_stream(options, (err, result) => {
          if (result) resolve(result);
          // Its errors are plain objects.
          else {
            const message = err?.message ?? 'Upload failed';
            reject(Object.assign(new Error(message), { status: err?.http_code }));
          }
        })
        .end(content);
    }),
  destroy: (publicId, options) =>
    cloudinary.uploader.destroy(publicId, options) as Promise<{ result: string }>,
};

/** Cloudinary keeps pictures and other files ("raw") apart. */
const resourceType = (kind: AttachmentKind): 'image' | 'raw' =>
  kind === 'image' ? 'image' : 'raw';

const statusOf = (err: unknown): unknown =>
  (err as { status?: unknown; http_code?: unknown } | null)?.status ??
  (err as { http_code?: unknown } | null)?.http_code;

/** Why Cloudinary refuses the account (wrong or limited keys), without the key's number. */
function refusal(err: unknown): { reason?: string } {
  const status = statusOf(err);
  // The SDK hides Cloudinary's own message for this one.
  if (status === 403) return { reason: 'The API key lacks permission to create or delete files' };
  const message = (err as { message?: unknown } | null)?.message;
  return status === 401 && typeof message === 'string'
    ? { reason: message.replace(/\d{6,}/g, '***').slice(0, 300) }
    : {};
}

export type CloudinaryConfig = Pick<
  Env,
  'CLOUDINARY_CLOUD_NAME' | 'CLOUDINARY_API_KEY' | 'CLOUDINARY_API_SECRET'
>;

/** Keeps uploaded files at Cloudinary. Logs no file names or addresses. */
export function createFileStorage(
  config: CloudinaryConfig,
  log: Pick<Logger, 'warn' | 'error'>,
  api: CloudinaryApi = cloudinaryApi,
): FileStorage {
  const account = config.CLOUDINARY_API_SECRET
    ? {
        cloud_name: config.CLOUDINARY_CLOUD_NAME,
        api_key: config.CLOUDINARY_API_KEY,
        api_secret: config.CLOUDINARY_API_SECRET,
      }
    : null;

  async function removeOne({ publicId, kind }: StoredFile): Promise<void> {
    try {
      // "not found" is fine too: it is gone.
      await api.destroy(publicId, {
        ...account,
        resource_type: resourceType(kind),
        // Also from the copies that Cloudinary's network keeps.
        invalidate: true,
      });
    } catch (err) {
      // With its id, so the file can still be deleted by hand.
      log.error({ publicId, status: statusOf(err), ...refusal(err) }, 'file.remove_failed');
    }
  }

  return {
    async upload(content, { publicId, kind }, { square } = {}) {
      if (!account) {
        throw new AppError('This server is not set up to keep files', 503, 'UPLOADS_UNAVAILABLE');
      }
      try {
        const { secure_url: url } = await api.upload(content, {
          ...account,
          public_id: publicId,
          resource_type: resourceType(kind),
          overwrite: true,
          invalidate: true,
          timeout: UPLOAD_TIMEOUT_MS,
          ...(square && {
            transformation: [{ width: square, height: square, crop: 'fill' }],
          }),
        });
        return { url };
      } catch (err) {
        const status = statusOf(err);
        log.error({ kind, status, ...refusal(err) }, 'file.upload_failed');
        if (kind === 'image' && status === 400) {
          throw new BadRequestError('This picture could not be read', 'INVALID_FILE');
        }
        throw new AppError(
          'The file could not be uploaded. Please try again.',
          502,
          'UPLOAD_FAILED',
        );
      }
    },

    async remove(files) {
      if (files.length === 0) return;
      if (!account) {
        log.warn({ count: files.length }, 'file.remove_skipped');
        return;
      }
      for (let start = 0; start < files.length; start += REMOVE_BATCH) {
        await Promise.all(files.slice(start, start + REMOVE_BATCH).map(removeOne));
      }
    },
  };
}
