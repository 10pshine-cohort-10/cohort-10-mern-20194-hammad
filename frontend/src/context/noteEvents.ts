import type { Note } from '../types/models';
import type { RealtimeEvents } from '../types/realtime';
import type { NotesQuery } from '../utils/notesQuery';
import { sortByReminder } from '../utils/reminders';

/** The loaded notes, and how many the server has in total. */
export interface NoteList {
  notes: Note[];
  total: number;
}

type NoteEventName = Extract<keyof RealtimeEvents, `note:${string}` | `notes:${string}`>;
export type NoteEvent = {
  [E in NoteEventName]: { type: E; payload: RealtimeEvents[E] };
}[NoteEventName];

export interface Applied {
  list: NoteList;
  /** Only the server knows the rest (order, search matches, notes not loaded): ask it. */
  refresh: boolean;
}

/** Whether the list the query describes has this note. Leaves out the search text. */
function belongs(note: Note, { view, label, color, type }: NotesQuery): boolean {
  const inView = {
    active: !note.trashedAt && !note.isArchived,
    archived: !note.trashedAt && note.isArchived,
    trash: Boolean(note.trashedAt),
    reminders: !note.trashedAt && Boolean(note.reminderAt),
  }[view ?? 'active'];
  return (
    inView &&
    (!label || note.labels.some((item) => item.id === label)) &&
    (!color || note.color === color) &&
    (!type || note.type === type)
  );
}

function without(list: NoteList, id: string): NoteList {
  if (!list.notes.some((note) => note.id === id)) return list;
  return { notes: list.notes.filter((note) => note.id !== id), total: Math.max(0, list.total - 1) };
}

function applyNote(list: NoteList, query: NotesQuery, note: Note, isNew: boolean): Applied {
  const existing = list.notes.find((item) => item.id === note.id);
  // An older version than the one shown: arrived late.
  if (existing && Date.parse(note.updatedAt) < Date.parse(existing.updatedAt)) {
    return { list, refresh: false };
  }
  if (!belongs(note, query)) return { list: without(list, note.id), refresh: false };

  const serverOrders = Boolean(query.q ?? query.sort);
  if (existing) {
    const notes = list.notes.map((item) => (item.id === note.id ? note : item));
    const placed = query.view === 'reminders' && !serverOrders ? sortByReminder(notes) : notes;
    return { list: { ...list, notes: placed }, refresh: serverOrders };
  }
  // On the plain dashboard a new note always comes first.
  if (isNew && Object.keys(query).length === 0) {
    return { list: { notes: [note, ...list.notes], total: list.total + 1 }, refresh: false };
  }
  return { list, refresh: true };
}

function applyOrder(
  list: NoteList,
  { q, sort, view }: NotesQuery,
  items: RealtimeEvents['notes:reordered']['items'],
): NoteList {
  const positions = new Map(items.map(({ id, position }) => [id, position]));
  const notes = list.notes.map((note) => {
    const position = positions.get(note.id);
    return position === undefined ? note : { ...note, position };
  });
  // Lists in another order don't move.
  if (q || sort || view === 'trash' || view === 'reminders') return { ...list, notes };
  notes.sort((a, b) => Number(b.isPinned) - Number(a.isPinned) || a.position - b.position);
  return { ...list, notes };
}

/**
 * What a change made in another tab does to the list this tab shows. Applying an event twice
 * gives the same list as applying it once.
 */
export function applyNoteEvent(list: NoteList, query: NotesQuery, event: NoteEvent): Applied {
  switch (event.type) {
    case 'note:created':
    case 'note:updated':
    case 'note:restored':
      return applyNote(list, query, event.payload.note, event.type === 'note:created');
    case 'note:deleted': {
      const { noteId, permanent } = event.payload;
      const known = list.notes.some((note) => note.id === noteId);
      const arrivesHere = query.view === 'trash' && !permanent;
      if (known) return { list: arrivesHere ? list : without(list, noteId), refresh: false };
      // Not among the loaded notes, but it may count towards the total.
      return { list, refresh: arrivesHere || list.notes.length < list.total };
    }
    case 'notes:reordered':
      return { list: applyOrder(list, query, event.payload.items), refresh: false };
    case 'notes:changed':
      return { list, refresh: true };
  }
}
