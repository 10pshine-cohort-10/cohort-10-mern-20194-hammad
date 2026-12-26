import { buildNote } from '../test-utils/renderApp';
import type { NotesQuery } from '../utils/notesQuery';
import { applyNoteEvent, type Applied, type NoteEvent, type NoteList } from './noteEvents';

const listOf = (...notes: NoteList['notes']): NoteList => ({ notes, total: notes.length });
const updated = (note: NoteList['notes'][number]): NoteEvent => ({
  type: 'note:updated',
  payload: { note },
});
const created = (note: NoteList['notes'][number]): NoteEvent => ({
  type: 'note:created',
  payload: { note },
});
const deleted = (noteId: string, permanent = false): NoteEvent => ({
  type: 'note:deleted',
  payload: { noteId, permanent },
});

const work = { id: 'l1', name: 'Work' };
const [a, b, c] = [
  buildNote({ title: 'A', position: 1 }),
  buildNote({ title: 'B', position: 2 }),
  buildNote({ title: 'C', position: 3 }),
];

describe('applyNoteEvent', () => {
  it('puts a new note first, once', () => {
    const first = applyNoteEvent(listOf(a), {}, created(b));
    expect(first).toEqual({ list: listOf(b, a), refresh: false });
    expect(applyNoteEvent(first.list, {}, created(b))).toEqual(first);
  });

  it('replaces a changed note in place, but not with an older version', () => {
    const changed = { ...a, title: 'Changed', updatedAt: '2026-12-02T10:00:00.000Z' };
    const result = applyNoteEvent(listOf(b, a), {}, updated(changed));
    expect(result).toEqual({ list: listOf(b, changed), refresh: false });
    expect(applyNoteEvent(result.list, {}, updated(a)).list).toBe(result.list);
  });

  const leaves: [string, NotesQuery, Partial<typeof a>][] = [
    ['archived: off the dashboard', {}, { isArchived: true }],
    ['unarchived: out of the archive', { view: 'archived' }, {}],
    ['restored: out of the trash', { view: 'trash' }, {}],
    ['reminder removed: off the reminders', { view: 'reminders' }, {}],
    ['label removed: off its page', { label: 'l1' }, {}],
    ['another colour', { color: 'red' }, {}],
    ['another type', { type: 'checklist' }, {}],
  ];
  it.each(leaves)('takes a note away that no longer belongs (%s)', (_name, query, change) => {
    const note = { ...a, ...change };
    const list = { notes: [a, b], total: 5 };
    const result = applyNoteEvent(list, query, updated(note));
    expect(result).toEqual({ list: { notes: [b], total: 4 }, refresh: false });
    expect(applyNoteEvent(result.list, query, updated(note))).toEqual(result);
  });

  const arrives: [string, NotesQuery, Partial<typeof a>][] = [
    ['unarchived', {}, {}],
    ['archived', { view: 'archived' }, { isArchived: true }],
    ['labelled', { label: 'l1' }, { labels: [work] }],
    ['a new reminder', { view: 'reminders' }, { reminderAt: '2027-01-05T10:00:00.000Z' }],
    ['a search', { q: 'milk' }, {}],
  ];
  it.each(arrives)('asks the server where an arriving note goes (%s)', (_name, query, change) => {
    const list = listOf(b);
    const result = applyNoteEvent(list, query, updated({ ...a, ...change }));
    expect(result).toEqual({ list, refresh: true });
  });

  it('refreshes searched and sorted lists, whose order may have changed', () => {
    expect(applyNoteEvent(listOf(a), { sort: 'title' }, updated(a)).refresh).toBe(true);
    expect(applyNoteEvent(listOf(a), { q: 'a' }, updated(a)).refresh).toBe(true);
  });

  it('moves a changed reminder to its place', () => {
    const soon = { ...a, reminderAt: '2099-01-01T10:00:00.000Z' };
    const later = { ...b, reminderAt: '2099-02-01T10:00:00.000Z' };
    const moved = { ...soon, reminderAt: '2099-03-01T10:00:00.000Z' };
    const query: NotesQuery = { view: 'reminders' };
    expect(applyNoteEvent(listOf(soon, later), query, updated(moved)).list.notes).toEqual([
      later,
      moved,
    ]);
  });

  it('takes a deleted note away; the trash asks for it, until it is deleted for good', () => {
    expect(applyNoteEvent(listOf(a, b), {}, deleted(a.id)).list).toEqual(listOf(b));
    const trash: NotesQuery = { view: 'trash' };
    const unchanged = (list: NoteList, refresh: boolean): Applied => ({ list, refresh });
    expect(applyNoteEvent(listOf(b), trash, deleted(a.id))).toEqual(unchanged(listOf(b), true));
    expect(applyNoteEvent(listOf(a), trash, deleted(a.id))).toEqual(unchanged(listOf(a), false));
    expect(applyNoteEvent(listOf(a, b), trash, deleted(a.id, true)).list).toEqual(listOf(b));
  });

  it('refreshes for an unknown deleted note only when notes are not loaded', () => {
    expect(applyNoteEvent(listOf(b), {}, deleted(a.id)).refresh).toBe(false);
    expect(applyNoteEvent({ notes: [b], total: 9 }, {}, deleted(a.id)).refresh).toBe(true);
  });

  it('follows a new order, pinned notes first', () => {
    const pinned = buildNote({ isPinned: true, position: 9 });
    const event: NoteEvent = {
      type: 'notes:reordered',
      payload: {
        items: [
          { id: c.id, position: 0 },
          { id: 'elsewhere', position: 1 },
        ],
      },
    };
    const { list, refresh } = applyNoteEvent(listOf(pinned, a, b, c), {}, event);
    expect(list.notes.map((note) => note.id)).toEqual([pinned.id, c.id, a.id, b.id]);
    expect(refresh).toBe(false);
    // A list sorted another way keeps its order.
    const sorted = applyNoteEvent(listOf(a, b, c), { sort: 'title' }, event).list.notes;
    expect(sorted.map((note) => note.position)).toEqual([1, 2, 0]);
  });

  it('refreshes after a change to many notes', () => {
    const list = listOf(a);
    expect(applyNoteEvent(list, {}, { type: 'notes:changed', payload: {} })).toEqual({
      list,
      refresh: true,
    });
  });
});
