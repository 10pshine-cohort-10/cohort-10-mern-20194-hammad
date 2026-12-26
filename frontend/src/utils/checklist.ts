import type { ChecklistItem, ChecklistItemInput } from '../types/models';

/** The API's limits (backend/src/utils/checklist.ts and models/note.model.ts). */
export const MAX_CHECKLIST_ITEMS = 200;
export const MAX_CHECKLIST_ITEM_LENGTH = 500;

/** A checklist item while it is being edited. `key` stays the same for the React list. */
export interface DraftItem {
  key: string;
  /** Saved items only. */
  id?: string;
  text: string;
  isChecked: boolean;
}

let nextKey = 0;

/** A key for an item that hasn't been saved yet. */
export function newItemKey(): string {
  nextKey += 1;
  return `new-${nextKey}`;
}

/** A saved checklist, in order, ready to edit. */
export function toDraft(items: readonly ChecklistItem[]): DraftItem[] {
  return [...items]
    .sort((a, b) => a.position - b.position)
    .map(({ id, text, isChecked }) => ({ key: id, id, text, isChecked }));
}

/** What the API gets: trimmed items, blank ones left out. */
export function toChecklistInput(items: readonly DraftItem[]): ChecklistItemInput[] {
  return items.flatMap(({ id, text, isChecked }) => {
    const trimmed = text.trim();
    if (!trimmed) return [];
    return [{ ...(id !== undefined && { id }), text: trimmed, isChecked }];
  });
}

/** Whether two drafts would save the same checklist. */
export function sameChecklist(a: readonly DraftItem[], b: readonly DraftItem[]): boolean {
  return JSON.stringify(toChecklistInput(a)) === JSON.stringify(toChecklistInput(b));
}

/** Unticked items first, then ticked ones, each in their own order. */
export function splitChecklist<T extends { isChecked: boolean }>(
  items: readonly T[],
): { open: T[]; done: T[] } {
  return {
    open: items.filter((item) => !item.isChecked),
    done: items.filter((item) => item.isChecked),
  };
}

const BLOCKS = 'p, h1, h2, h3, h4, h5, h6, pre';

/** The lines of a note's HTML: one per paragraph, heading or line break. */
export function htmlToLines(html: string): string[] {
  const doc = new DOMParser().parseFromString(html, 'text/html');
  doc.querySelectorAll('br').forEach((br) => br.replaceWith('\n'));
  const blocks = Array.from(doc.body.querySelectorAll(BLOCKS));
  const texts =
    blocks.length > 0 ? blocks.map((block) => block.textContent) : [doc.body.textContent];
  return texts
    .flatMap((text) => text.split('\n'))
    .map((line) => line.trim())
    .filter((line) => line !== '');
}

/** Showing checkboxes: each line of the text becomes an unticked item. */
export function htmlToDraft(html: string): DraftItem[] {
  return htmlToLines(html)
    .slice(0, MAX_CHECKLIST_ITEMS)
    .map((line) => ({
      key: newItemKey(),
      text: line.slice(0, MAX_CHECKLIST_ITEM_LENGTH),
      isChecked: false,
    }));
}

const ESCAPES: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' };

/** Hiding checkboxes: each item becomes a paragraph of text. */
export function draftToHtml(items: readonly DraftItem[]): string {
  return toChecklistInput(items)
    .map(({ text }) => `<p>${text.replace(/[&<>"]/g, (char) => ESCAPES[char] ?? char)}</p>`)
    .join('');
}
