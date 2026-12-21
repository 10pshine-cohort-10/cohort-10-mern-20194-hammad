import { act, renderHook, screen, waitFor } from '@testing-library/react';
import type { ReactElement, ReactNode } from 'react';
import { notesApi } from '../api/notes.api';
import { useNotes } from '../hooks/useNotes';
import { apiError, buildNote, pageOf } from '../test-utils/renderApp';
import type { NotesQuery } from '../utils/notesQuery';
import { ToastProvider } from './ToastContext';
import { NotesProvider } from './NotesContext';

jest.mock('../api/notes.api');
const mockedNotes = jest.mocked(notesApi);

function wrapper({ children }: { children: ReactNode }): ReactElement {
  return (
    <ToastProvider>
      <NotesProvider>{children}</NotesProvider>
    </ToastProvider>
  );
}

async function renderNotes(): Promise<{ current: ReturnType<typeof useNotes> }> {
  const { result } = renderHook(() => useNotes(), { wrapper });
  await waitFor(() => expect(result.current.status).not.toBe('loading'));
  return result;
}

describe('NotesProvider', () => {
  afterEach(() => jest.resetAllMocks());

  it('loads the first page of notes', async () => {
    const notes = [buildNote(), buildNote()];
    mockedNotes.list.mockResolvedValue(pageOf(notes, 2));

    const result = await renderNotes();

    expect(mockedNotes.list).toHaveBeenCalledWith(1, {});
    expect(result.current).toMatchObject({ status: 'ready', notes, total: 2, error: null });
  });

  it('reports a load error, and reload tries again', async () => {
    mockedNotes.list.mockRejectedValueOnce(apiError(0, 'NETWORK_ERROR', 'Cannot reach the server'));
    const result = await renderNotes();
    expect(result.current).toMatchObject({ status: 'error', error: 'Cannot reach the server' });

    mockedNotes.list.mockResolvedValueOnce(pageOf([buildNote()]));
    act(() => result.current.reload());
    expect(result.current.status).toBe('loading');
    await waitFor(() => expect(result.current.status).toBe('ready'));
    expect(result.current.notes).toHaveLength(1);
  });

  it('ignores an answer that arrives after a newer reload', async () => {
    let resolveFirst: (value: ReturnType<typeof pageOf>) => void = () => undefined;
    mockedNotes.list
      .mockReturnValueOnce(new Promise((resolve) => (resolveFirst = resolve)))
      .mockResolvedValueOnce(pageOf([buildNote({ title: 'fresh' })]));

    const { result } = renderHook(() => useNotes(), { wrapper });
    act(() => result.current.reload());
    await waitFor(() => expect(result.current.status).toBe('ready'));

    await act(async () => {
      resolveFirst(pageOf([buildNote({ title: 'stale' })]));
      await Promise.resolve();
    });
    expect(result.current.notes.map((n) => n.title)).toEqual(['fresh']);
  });

  it('createNote adds the new note to the top', async () => {
    const existing = buildNote();
    const created = buildNote({ title: 'New' });
    mockedNotes.list.mockResolvedValue(pageOf([existing]));
    mockedNotes.create.mockResolvedValue(created);
    const result = await renderNotes();

    await act(() => result.current.createNote({ title: 'New' }));

    expect(mockedNotes.create).toHaveBeenCalledWith({ title: 'New' });
    expect(result.current.notes).toEqual([created, existing]);
    expect(result.current.total).toBe(2);
  });

  it('updateNote replaces the note in place', async () => {
    const [a, b] = [buildNote(), buildNote()];
    const changed = { ...b, title: 'Changed' };
    mockedNotes.list.mockResolvedValue(pageOf([a, b]));
    mockedNotes.update.mockResolvedValue(changed);
    const result = await renderNotes();

    await act(() => result.current.updateNote(b.id, { title: 'Changed' }));

    expect(result.current.notes).toEqual([a, changed]);
  });

  it('deleteNote removes the note at once and confirms with a toast', async () => {
    const [a, b] = [buildNote(), buildNote()];
    mockedNotes.list.mockResolvedValue(pageOf([a, b]));
    let finish: () => void = () => undefined;
    mockedNotes.remove.mockReturnValue(new Promise<void>((resolve) => (finish = resolve)));
    const result = await renderNotes();

    let pending: Promise<void> = Promise.resolve();
    act(() => {
      pending = result.current.deleteNote(a.id);
    });
    // Gone before the server answers.
    expect(result.current.notes).toEqual([b]);
    expect(result.current.total).toBe(1);

    await act(async () => {
      finish();
      await pending;
    });
    expect(await screen.findByText('Note moved to trash')).toBeInTheDocument();
  });

  it('deleteNote puts the note back where it was if the server refuses', async () => {
    const [a, b, c] = [buildNote(), buildNote(), buildNote()];
    mockedNotes.list.mockResolvedValue(pageOf([a, b, c]));
    mockedNotes.remove.mockRejectedValue(apiError(500, 'INTERNAL_ERROR', 'Server error'));
    const result = await renderNotes();

    await act(() => result.current.deleteNote(b.id));

    expect(result.current.notes).toEqual([a, b, c]);
    expect(result.current.total).toBe(3);
    expect(await screen.findByText('Could not delete the note. Server error')).toBeInTheDocument();
  });

  it('deleteNote ignores an id that is not loaded', async () => {
    mockedNotes.list.mockResolvedValue(pageOf([buildNote()]));
    const result = await renderNotes();

    await act(() => result.current.deleteNote('missing'));
    expect(mockedNotes.remove).not.toHaveBeenCalled();
  });

  it('loadMore appends the next page without duplicates', async () => {
    const [a, b, c] = [buildNote(), buildNote(), buildNote()];
    mockedNotes.list
      .mockResolvedValueOnce(pageOf([a, b], 3))
      .mockResolvedValueOnce(pageOf([b, c], 3, 2));
    const result = await renderNotes();

    await act(() => result.current.loadMore());

    expect(mockedNotes.list).toHaveBeenLastCalledWith(2, {});
    expect(result.current.notes).toEqual([a, b, c]);
    expect(result.current.loadingMore).toBe(false);
  });

  it('loadMore shows a toast when it fails', async () => {
    mockedNotes.list
      .mockResolvedValueOnce(pageOf([buildNote()], 5))
      .mockRejectedValueOnce(apiError(0, 'TIMEOUT', 'Too slow'));
    const result = await renderNotes();

    await act(() => result.current.loadMore());

    expect(await screen.findByText('Could not load more notes. Too slow')).toBeInTheDocument();
    expect(result.current.notes).toHaveLength(1);
  });

  describe('with a query', () => {
    function renderQuery(first: NotesQuery): {
      result: { current: ReturnType<typeof useNotes> };
      setQuery: (next: NotesQuery) => void;
    } {
      let query = first;
      const { result, rerender } = renderHook(() => useNotes(), {
        wrapper: ({ children }: { children: ReactNode }) => (
          <ToastProvider>
            <NotesProvider query={query}>{children}</NotesProvider>
          </ToastProvider>
        ),
      });
      return {
        result,
        setQuery: (next) => {
          query = next;
          rerender();
        },
      };
    }

    it('keeps the old notes while a new query loads', async () => {
      const [a, b] = [buildNote(), buildNote()];
      mockedNotes.list.mockResolvedValueOnce(pageOf([a])).mockResolvedValueOnce(pageOf([b]));
      const milk: NotesQuery = { q: 'milk' };
      const { result, setQuery } = renderQuery({});
      await waitFor(() => expect(result.current.notes).toEqual([a]));

      setQuery(milk);
      expect(mockedNotes.list).toHaveBeenLastCalledWith(1, milk);
      expect(result.current).toMatchObject({ status: 'ready', notes: [a], refreshing: true });
      expect(result.current.query).toEqual({});

      await waitFor(() => expect(result.current.notes).toEqual([b]));
      expect(result.current).toMatchObject({ query: milk, refreshing: false });
    });

    it('createNote asks the server again instead of guessing the position', async () => {
      const match = buildNote();
      mockedNotes.list.mockResolvedValue(pageOf([match]));
      mockedNotes.create.mockResolvedValue(buildNote({ title: 'No match' }));
      const { result } = renderQuery({ q: 'milk' });
      await waitFor(() => expect(result.current.status).toBe('ready'));

      await act(() => result.current.createNote({ title: 'No match' }));

      expect(mockedNotes.list).toHaveBeenCalledTimes(2);
      expect(result.current.notes).toEqual([match]);
    });

    it('drops a "load more" answer that belongs to an older query', async () => {
      const [a, b, late] = [buildNote(), buildNote(), buildNote()];
      let finish: (page: ReturnType<typeof pageOf>) => void = () => undefined;
      mockedNotes.list
        .mockResolvedValueOnce(pageOf([a], 2))
        .mockReturnValueOnce(new Promise((resolve) => (finish = resolve)))
        .mockResolvedValueOnce(pageOf([b]));
      const { result, setQuery } = renderQuery({});
      await waitFor(() => expect(result.current.status).toBe('ready'));

      let more: Promise<void> = Promise.resolve();
      act(() => {
        more = result.current.loadMore();
      });
      setQuery({ q: 'b' });
      await waitFor(() => expect(result.current.notes).toEqual([b]));
      await act(async () => {
        finish(pageOf([late], 2, 2));
        await more;
      });
      expect(result.current.notes).toEqual([b]);
    });
  });

  it('useNotes throws outside the provider', () => {
    jest.spyOn(console, 'error').mockImplementation(() => undefined);
    expect(() => renderHook(() => useNotes())).toThrow(
      'useNotes must be used inside <NotesProvider>',
    );
  });
});
