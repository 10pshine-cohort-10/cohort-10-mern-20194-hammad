import type { DndContextProps } from '@dnd-kit/core';
import { act, fireEvent, screen } from '@testing-library/react';
import { authApi } from '../../api/auth.api';
import { notesApi } from '../../api/notes.api';
import { apiError, buildNote, demoUser, pageOf, renderAt } from '../../test-utils/renderApp';

jest.mock('../../api/auth.api');
jest.mock('../../api/notes.api');

// jsdom has no layout, so real dragging can't be simulated: keep dnd-kit, but capture the
// props of each grid's DndContext (by the grid's label) to call onDragEnd as a drop would.
const mockContexts = new Map<string, DndContextProps>();
jest.mock('@dnd-kit/core', () => {
  const actual = jest.requireActual<typeof import('@dnd-kit/core')>('@dnd-kit/core');
  const { createElement } = jest.requireActual<typeof import('react')>('react');
  type MockLabelled = { props: { children: { props: { 'aria-label': string } } } };
  return {
    ...actual,
    DndContext: (props: Parameters<typeof actual.DndContext>[0]) => {
      const label = (props.children as MockLabelled).props.children.props['aria-label'];
      mockContexts.set(label, props);
      return createElement(actual.DndContext, props);
    },
  };
});

const mockedNotes = jest.mocked(notesApi);

/** Drops `active` on `over` (null: outside) in the grid with this label. */
function drop(grid: string, active: string, over: string | null): void {
  const props = mockContexts.get(grid);
  if (!props) throw new Error(`No grid named ${grid}`);
  act(() => {
    props.onDragEnd?.({
      active: { id: active },
      over: over === null ? null : { id: over },
    } as unknown as Parameters<NonNullable<DndContextProps['onDragEnd']>>[0]);
  });
}

const titles = (): string[] =>
  screen.getAllByRole('article').map((card) => card.textContent?.split('Body')[0] ?? '');

describe('SortableNoteGrid', () => {
  afterEach(() => {
    jest.resetAllMocks();
    mockContexts.clear();
  });

  async function open(notes: ReturnType<typeof buildNote>[]): Promise<void> {
    jest.mocked(authApi).me.mockResolvedValue(demoUser);
    mockedNotes.list.mockResolvedValue(pageOf(notes));
    renderAt('/');
    await screen.findByRole('article', { name: notes[0]?.title });
  }

  it('saves the new order of the section with positions before every other note', async () => {
    const [a, b, c] = ['A', 'B', 'C'].map((title) => buildNote({ title }));
    mockedNotes.reorder.mockResolvedValue();
    await open([a!, b!, c!]);

    drop('Notes', a!.id, c!.id);

    expect(titles()).toEqual(['B', 'C', 'A']);
    expect(mockedNotes.reorder).toHaveBeenCalledWith([
      { id: b!.id, position: -3 },
      { id: c!.id, position: -2 },
      { id: a!.id, position: -1 },
    ]);
  });

  it('keeps notes on later pages after the section (new notes have negative positions)', async () => {
    // The first page of a longer list: later pages hold positions -27 and up.
    const [a, b, c] = [
      ['A', -29],
      ['B', -28],
      ['C', -27],
    ].map(([title, position]) => buildNote({ title: String(title), position: Number(position) }));
    mockedNotes.reorder.mockResolvedValue();
    await open([a!, b!, c!]);

    drop('Notes', a!.id, c!.id);

    expect(mockedNotes.reorder).toHaveBeenCalledWith([
      { id: b!.id, position: -30 },
      { id: c!.id, position: -29 },
      { id: a!.id, position: -28 },
    ]);
  });

  it('does nothing when dropped in place or outside the grid', async () => {
    const [a, b] = ['A', 'B'].map((title) => buildNote({ title }));
    await open([a!, b!]);

    drop('Notes', a!.id, a!.id);
    drop('Notes', a!.id, null);

    expect(mockedNotes.reorder).not.toHaveBeenCalled();
    expect(titles()).toEqual(['A', 'B']);
  });

  it('puts the old order back if the server refuses', async () => {
    const [a, b] = ['A', 'B'].map((title) => buildNote({ title }));
    mockedNotes.reorder.mockRejectedValue(apiError(500, 'INTERNAL_ERROR', 'Boom'));
    await open([a!, b!]);

    drop('Notes', b!.id, a!.id);

    expect(await screen.findByText('Could not save the new order. Boom')).toBeInTheDocument();
    expect(titles()).toEqual(['A', 'B']);
  });

  it('reorders pinned notes among themselves, leaving the others alone', async () => {
    const p1 = buildNote({ title: 'P1', isPinned: true });
    const p2 = buildNote({ title: 'P2', isPinned: true });
    const o1 = buildNote({ title: 'O1' });
    mockedNotes.reorder.mockResolvedValue();
    await open([p1, p2, o1]);

    drop('Pinned notes', p2.id, p1.id);

    expect(titles()).toEqual(['P2', 'P1', 'O1']);
    expect(mockedNotes.reorder).toHaveBeenCalledWith([
      { id: p2.id, position: -2 },
      { id: p1.id, position: -1 },
    ]);
  });

  it('cancels the click that ends a drag, and only that click', async () => {
    const [a, b] = ['A', 'B'].map((title) => buildNote({ title }));
    await open([a!, b!]);
    const now = jest.spyOn(Date, 'now').mockReturnValue(10_000);
    const link = screen.getByRole('link', { name: 'Open note: A' });
    // Seen on the link itself, before the router's own handler cancels the click.
    const cancelled: boolean[] = [];
    link.addEventListener('click', (event) => cancelled.push(event.defaultPrevented));

    drop('Notes', a!.id, null);
    now.mockReturnValue(10_900);
    fireEvent.click(link);
    fireEvent.click(link);
    drop('Notes', a!.id, null);
    now.mockReturnValue(12_000);
    fireEvent.click(link);

    expect(cancelled).toEqual([true, false, false]);
    now.mockRestore();
  });

  it('announces moves by note title', async () => {
    const [a, b] = ['A', 'B'].map((title) => buildNote({ title }));
    await open([a!, b!]);

    const { announcements } = mockContexts.get('Notes')?.accessibility ?? {};
    const active = { id: a!.id } as never;
    expect(announcements?.onDragStart({ active })).toBe('Picked up A.');
    expect(announcements?.onDragOver({ active, over: { id: b!.id } } as never)).toBe(
      'A is at position 2 of 2.',
    );
    expect(announcements?.onDragOver({ active, over: null })).toBeUndefined();
    expect(announcements?.onDragEnd({ active, over: { id: b!.id } } as never)).toBe(
      'A dropped at position 2 of 2.',
    );
    expect(announcements?.onDragEnd({ active, over: null })).toBe('A dropped.');
    expect(announcements?.onDragCancel({ active, over: null })).toBe('Moving A was cancelled.');
  });
});
