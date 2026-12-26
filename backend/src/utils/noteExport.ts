import type { NoteRecord } from '../types/note';
import {
  EXPORT_VERSION,
  type ExportedNote,
  type ExportFile,
  type ExportFormat,
} from '../types/transfer';
import { escapeMarkdown, htmlToMarkdown } from './htmlToMarkdown';

const MAX_SLUG_LENGTH = 60;

/** "Trip: Hunza, 2027!" -> "trip-hunza-2027". Letters of every script are kept. */
export function slugify(title: string): string {
  const words =
    title
      .normalize('NFC')
      .toLowerCase()
      .match(/[\p{L}\p{M}\p{N}]+/gu) ?? [];
  // By code point, so a character outside the basic plane is never cut in half.
  return [...words.join('-')].slice(0, MAX_SLUG_LENGTH).join('').replace(/-$/, '');
}

export function noteFilename(note: Pick<NoteRecord, 'title'>, format: ExportFormat): string {
  return `${slugify(note.title) || 'untitled-note'}.${format}`;
}

export function toExportedNote(note: NoteRecord): ExportedNote {
  return {
    title: note.title,
    type: note.type,
    content: note.content,
    checklist: note.checklist.map(({ text, isChecked }) => ({ text, isChecked })),
    color: note.color,
    labels: note.labels.map((label) => label.name),
    isPinned: note.isPinned,
    isArchived: note.isArchived,
    reminderAt: note.reminderAt,
    attachments: note.attachments.map(({ originalName, url }) => ({ name: originalName, url })),
    createdAt: note.createdAt,
    updatedAt: note.updatedAt,
  };
}

export function toExportJson(notes: readonly NoteRecord[], exportedAt: Date): string {
  const file: ExportFile = {
    version: EXPORT_VERSION,
    exportedAt,
    notes: notes.map(toExportedNote),
  };
  return `${JSON.stringify(file, null, 2)}\n`;
}

/** The title and the body with a blank line between, leaving out whichever is empty. */
function joinParts(title: string, body: string): string {
  return `${[title, body].filter(Boolean).join('\n\n')}\n`;
}

export function toPlainText(note: NoteRecord): string {
  const body =
    note.type === 'checklist'
      ? note.checklist.map((item) => `[${item.isChecked ? 'x' : ' '}] ${item.text}`).join('\n')
      : note.contentText;
  return joinParts(note.title, body);
}

export function toMarkdown(note: NoteRecord): string {
  const oneLine = (text: string): string => escapeMarkdown(text.replace(/\s+/g, ' '));
  const body =
    note.type === 'checklist'
      ? note.checklist
          .map((item) => `- [${item.isChecked ? 'x' : ' '}] ${oneLine(item.text)}`)
          .join('\n')
      : htmlToMarkdown(note.content);
  return joinParts(note.title && `# ${oneLine(note.title)}`, body);
}
