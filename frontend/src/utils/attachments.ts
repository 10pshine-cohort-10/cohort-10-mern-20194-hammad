/** The same limits as the server (backend/src/utils/fileTypes.ts and upload.service.ts). */
export const MAX_ATTACHMENTS = 5;
const MB = 1024 * 1024;
const MAX_IMAGE_MB = 5;
const MAX_FILE_MB = 10;

const IMAGE_TYPES = ['jpg', 'jpeg', 'png', 'webp', 'gif'];
const FILE_TYPES = [...IMAGE_TYPES, 'pdf', 'txt', 'docx'];

const accept = (types: string[]): string => types.map((type) => `.${type}`).join(',');

/** For a file input's `accept`. */
export const IMAGE_ACCEPT = accept(IMAGE_TYPES);
export const FILE_ACCEPT = accept(FILE_TYPES);

function extensionOf(name: string): string {
  return /\.([^.]+)$/.exec(name)?.[1]?.toLowerCase() ?? '';
}

/** Why the server would refuse this file, or null. Saves sending it in vain. */
export function fileProblem(file: File, imagesOnly = false): string | null {
  const type = extensionOf(file.name);
  const isImage = IMAGE_TYPES.includes(type);
  if (imagesOnly && !isImage) return 'Choose a JPG, PNG, WebP or GIF picture.';
  if (!FILE_TYPES.includes(type)) {
    return `“${file.name}” can’t be attached. Choose a picture (JPG, PNG, WebP, GIF), PDF, TXT or DOCX file.`;
  }
  if (file.size === 0) return `“${file.name}” is empty.`;
  const limit = isImage ? MAX_IMAGE_MB : MAX_FILE_MB;
  if (file.size > limit * MB) return `“${file.name}” is larger than ${limit} MB.`;
  return null;
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < MB) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / MB).toFixed(1)} MB`;
}

const CLOUDINARY_IMAGE = /^(https:\/\/res\.cloudinary\.com\/[^/]+\/image\/upload\/)/;

/** A smaller version of a Cloudinary picture, in the best format for the browser. */
export function sizedImage(url: string, width: number): string {
  return url.replace(CLOUDINARY_IMAGE, `$1c_limit,w_${width},q_auto,f_auto/`);
}

/** The file as it was uploaded: Cloudinary may otherwise compress a picture or change its type. */
export function originalFile(url: string): string {
  return url.replace(CLOUDINARY_IMAGE, '$1fl_original/');
}
