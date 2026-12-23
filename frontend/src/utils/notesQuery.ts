import type { NoteColor, NoteType } from '../types/models';
import type { NoteView } from './noteViews';

export const NOTE_COLORS: readonly NoteColor[] = [
  'default',
  'red',
  'orange',
  'yellow',
  'green',
  'teal',
  'blue',
  'purple',
  'pink',
  'brown',
  'gray',
];
export const NOTE_TYPES: readonly NoteType[] = ['text', 'checklist'];
const SORTS = ['updated', 'created', 'title'] as const;
const ORDERS = ['asc', 'desc'] as const;

/** The API's limit. */
export const MAX_SEARCH_LENGTH = 100;

/**
 * What narrows and orders a list of notes. Kept in the URL (?q=&color=&type=&sort=&order=),
 * except the view and label, which come from the page: /archive, /trash or /labels/:id. No view
 * means the dashboard.
 */
export interface NotesQuery {
  view?: Exclude<NoteView, 'active'>;
  /** A label's page: only its notes. */
  label?: string;
  q?: string;
  color?: NoteColor;
  type?: NoteType;
  sort?: (typeof SORTS)[number];
  order?: (typeof ORDERS)[number];
}

function oneOf<T extends string>(allowed: readonly T[], value: string | null): T | undefined {
  return allowed.find((item) => item === value);
}

/** Reads the query from the URL. Values the API would refuse (a hand-edited URL) are ignored. */
export function parseNotesQuery(params: URLSearchParams): NotesQuery {
  const q = params.get('q')?.trim().slice(0, MAX_SEARCH_LENGTH);
  const color = oneOf(NOTE_COLORS, params.get('color'));
  const type = oneOf(NOTE_TYPES, params.get('type'));
  const sort = oneOf(SORTS, params.get('sort'));
  const order = oneOf(ORDERS, params.get('order'));
  return {
    ...(q && { q }),
    ...(color && { color }),
    ...(type && { type }),
    ...(sort && { sort }),
    ...(sort && order && { order }),
  };
}

/** Whether some notes may be hidden (sorting alone hides nothing). */
export function isNarrowed({ q, color, type }: NotesQuery): boolean {
  return Boolean(q ?? color ?? type);
}

/** Copies the params with some changed; undefined or '' removes one. */
export function withParams(
  params: URLSearchParams,
  changes: Record<string, string | undefined>,
): URLSearchParams {
  const next = new URLSearchParams(params);
  for (const [name, value] of Object.entries(changes)) {
    if (value) next.set(name, value);
    else next.delete(name);
  }
  return next;
}
