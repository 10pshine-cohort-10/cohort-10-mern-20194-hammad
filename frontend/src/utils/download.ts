/** A file from the API, ready to save. */
export interface DownloadedFile {
  filename: string;
  text: string;
}

/** The largest import file the server takes (backend/src/middlewares/uploadFile.ts). */
export const MAX_IMPORT_BYTES = 2 * 1024 * 1024;

/** The name in a Content-Disposition header: filename* (any script), else filename. */
export function filenameFrom(header: unknown, fallback = 'download'): string {
  if (typeof header !== 'string') return fallback;
  const encoded = /filename\*=UTF-8''([^;]+)/i.exec(header)?.[1];
  if (encoded) {
    try {
      return decodeURIComponent(encoded);
    } catch {
      // Malformed: use the plain name.
    }
  }
  return /filename="?([^";]+)"?/i.exec(header)?.[1] ?? fallback;
}

/** Saves the file through the browser, as clicking a download link does. */
export function saveFile({ filename, text }: DownloadedFile): void {
  saveBlob(filename, new Blob([text], { type: 'text/plain;charset=utf-8' }));
}

/**
 * Downloads a file from another site under its own name. (A plain link can't: browsers ignore
 * its `download` name for other sites.)
 */
export async function downloadFrom(url: string, filename: string): Promise<void> {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`The file could not be loaded (${response.status}).`);
  saveBlob(filename, await response.blob());
}

function saveBlob(filename: string, blob: Blob): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.append(link);
  link.click();
  link.remove();
  // After the browser has started reading it.
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
