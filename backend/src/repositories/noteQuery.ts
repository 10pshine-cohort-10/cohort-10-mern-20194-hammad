import { trusted, type SortOrder } from 'mongoose';
import type { NoteColor, NoteType } from '../models/note.model';
import { escapeRegex } from '../utils/escapeRegex';

export const NOTE_SORTS = ['updated', 'created', 'title', 'manual'] as const;
export type NoteSort = (typeof NOTE_SORTS)[number];

export const SORT_ORDERS = ['asc', 'desc'] as const;

/** What a list of notes can be narrowed and ordered by. */
export interface NoteListOptions {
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

/** The user's active notes (not archived, not trashed) that match every given option. */
export function buildNoteFilter(
  userId: string,
  { q, color, type, label }: NoteListOptions,
  mode: SearchMode = searchModeFor(q),
): Record<string, unknown> {
  return {
    user: userId,
    isArchived: false,
    trashedAt: null,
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
 * Pinned notes first, then the chosen field; _id breaks ties so pages never overlap. Full-text
 * results without a chosen sort come best match first instead.
 */
export function buildNoteSort({ sort, order }: NoteListOptions, mode?: SearchMode): SortSpec {
  if (mode === 'text' && !sort) return { score: { $meta: 'textScore' }, updatedAt: -1, _id: -1 };

  const field = sort ?? 'updated';
  const ascending = order ? order === 'asc' : field === 'title' || field === 'manual';
  const direction = ascending ? 1 : -1;
  return { isPinned: -1, [SORT_FIELDS[field]]: direction, _id: direction };
}
