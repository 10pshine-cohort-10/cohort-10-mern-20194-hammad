import { MAX_CHECKLIST_TEXT_LENGTH } from '../models/note.model';

/** Most items one checklist note may hold. */
export const MAX_CHECKLIST_ITEMS = 200;

/** A checklist item as the client sends it: id only for an item that already exists. */
export interface ChecklistItemInput {
  id?: string | undefined;
  text: string;
  isChecked: boolean;
}

/** A checklist item ready to store: positions follow the order of the list. */
export interface ChecklistItemData {
  id?: string;
  text: string;
  isChecked: boolean;
  position: number;
}

/** Drops blank items and numbers the rest in the order they were sent. */
export function normalizeChecklist(items: readonly ChecklistItemInput[]): ChecklistItemData[] {
  return items
    .map((item) => ({ ...item, text: item.text.trim() }))
    .filter((item) => item.text !== '')
    .map(({ id, text, isChecked }, position) => ({
      ...(id !== undefined && { id }),
      text,
      isChecked,
      position,
    }));
}

/** The plain text of a checklist (one item per line), stored as contentText for search. */
export function checklistToText(items: readonly Pick<ChecklistItemData, 'text'>[]): string {
  return items.map((item) => item.text).join('\n');
}

/** Turning a text note into a checklist: each non-blank line becomes an unticked item. */
export function textToChecklist(text: string): ChecklistItemInput[] {
  return text
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line !== '')
    .slice(0, MAX_CHECKLIST_ITEMS)
    .map((line) => ({ text: line.slice(0, MAX_CHECKLIST_TEXT_LENGTH), isChecked: false }));
}

const HTML_ESCAPES: Record<string, string> = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;',
};

function escapeHtml(text: string): string {
  return text.replace(/[&<>"']/g, (char) => HTML_ESCAPES[char] ?? char);
}

/** Turning a checklist into a text note: one paragraph per item, ticked or not. */
export function checklistToHtml(items: readonly Pick<ChecklistItemData, 'text'>[]): string {
  return items.map((item) => `<p>${escapeHtml(item.text)}</p>`).join('');
}
