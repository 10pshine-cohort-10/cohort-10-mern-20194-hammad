import { trusted, type SortOrder } from 'mongoose';
import type { NoteColor, NoteType } from '../models/note.model';
import { escapeRegex } from '../utils/escapeRegex';

export const NOTE_SORTS = ['updated', 'created', 'title', 'manual'] as const;
export type NoteSort = (typeof NOTE_SORTS)[number];

/**
 * Where a note is: on the dashboard, in the archive or in the trash. "reminders" lists the
 * notes with a reminder, archived ones included, outside the trash.
 */
export const NOTE_VIEWS = ['active', 'archived', 'trash', 'reminders'] as const;
export type NoteListView = (typeof NOTE_VIEWS)[number];

export const SORT_ORDERS = ['asc', 'desc'] as const;

/** What a list of notes can be narrowed and ordered by. */
export interface NoteListOptions {
  view?: NoteListView | undefined;
  q?: string | undefined;
  color?: NoteColor | undefined;
  type?: NoteType | undefined;
  label?: string | undefined;
  sort?: NoteSort | undefined;
  order?: (typeof SORT_ORDERS)[number] | undefined;
}

/**
 * - text: MongoDB full-text search. Uses the text index, matches whole words and word forms
 *   ("plan" finds "planning") and scores the results.
 * - substring: a literal, case-insensitive match anywhere ("gro" finds "Groceries").
 */
export type SearchMode = 'text' | 'substring';

/** Shorter searches are never whole words, so full-text search would miss them. */
const MIN_TEXT_SEARCH_LENGTH = 3;

export function searchModeFor(q: string | undefined): SearchMode {
  return q !== undefined && q.length >= MIN_TEXT_SEARCH_LENGTH ? 'text' : 'substring';
}

function buildSearch(q: string, mode: SearchMode): Record<string, unknown> {
  // trusted(): the global sanitizeFilter option would otherwise neutralize the operator. Only
  // a validated string goes into it.
  if (mode === 'text') return { $text: trusted({ $search: q }) };
  const pattern = new RegExp(escapeRegex(q), 'i');
  return { $or: [{ title: pattern }, { contentText: pattern }] };
}

/** Matches notes in the trash. A fresh object each time: Mongoose may change filters. */
export function isTrashed(): Record<string, unknown> {
  return { trashedAt: trusted({ $ne: null }) };
}

/** A trashed note keeps its isArchived flag, so restoring puts it back where it was. */
function buildView(view: NoteListView): Record<string, unknown> {
  if (view === 'trash') return isTrashed();
  if (view === 'reminders') return { trashedAt: null, reminderAt: trusted({ $ne: null }) };
  return { isArchived: view === 'archived', trashedAt: null };
}

/** The user's notes in one view (active by default) that match every given option. */
export function buildNoteFilter(
  userId: string,
  { view = 'active', q, color, type, label }: NoteListOptions,
  mode: SearchMode = searchModeFor(q),
): Record<string, unknown> {
  return {
    user: userId,
    ...buildView(view),
    ...(color && { color }),
    ...(type && { type }),
    ...(label && { labels: label }),
    ...(q && buildSearch(q, mode)),
  };
}

const SORT_FIELDS: Record<NoteSort, string> = {
  updated: 'updatedAt',
  created: 'createdAt',
  title: 'title',
  manual: 'position',
};

type SortSpec = Record<string, SortOrder | { $meta: 'textScore' }>;

/**
 * Pinned notes first, then the chosen field; _id breaks ties so pages never overlap. Without a
 * chosen sort, full-text results come best match first, the trash comes last deleted first, and
 * other notes follow their manual position, then the last edit.
 */
export function buildNoteSort({ view, sort, order }: NoteListOptions, mode?: SearchMode): SortSpec {
  if (!sort) {
    if (mode === 'text') return { score: { $meta: 'textScore' }, updatedAt: -1, _id: -1 };
    if (!order && view === 'trash') return { trashedAt: -1, _id: -1 };
    if (!order) return { isPinned: -1, position: 1, updatedAt: -1, _id: -1 };
  }

  const field = sort ?? 'updated';
  const ascending = order ? order === 'asc' : field === 'title' || field === 'manual';
  const direction = ascending ? 1 : -1;
  return { isPinned: -1, [SORT_FIELDS[field]]: direction, _id: direction };
}
