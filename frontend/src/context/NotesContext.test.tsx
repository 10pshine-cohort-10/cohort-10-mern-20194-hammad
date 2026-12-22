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

  it('trashNote removes the note at once and confirms with a toast', async () => {
    const [a, b] = [buildNote(), buildNote()];
    mockedNotes.list.mockResolvedValue(pageOf([a, b]));
    let finish: () => void = () => undefined;
    mockedNotes.remove.mockReturnValue(new Promise<void>((resolve) => (finish = resolve)));
    const result = await renderNotes();

    let pending: Promise<void> = Promise.resolve();
    act(() => {
      pending = result.current.trashNote(a.id);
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

  it('trashNote puts the note back where it was if the server refuses', async () => {
    const [a, b, c] = [buildNote(), buildNote(), buildNote()];
    mockedNotes.list.mockResolvedValue(pageOf([a, b, c]));
    mockedNotes.remove.mockRejectedValue(apiError(500, 'INTERNAL_ERROR', 'Server error'));
    const result = await renderNotes();

    await act(() => result.current.trashNote(b.id));

    expect(result.current.notes).toEqual([a, b, c]);
    expect(result.current.total).toBe(3);
    expect(await screen.findByText('Could not delete the note. Server error')).toBeInTheDocument();
  });

  it('Undo in the toast puts the note back where it was, as the server returns it', async () => {
    const [a, b, c] = [buildNote(), buildNote(), buildNote()];
    mockedNotes.list.mockResolvedValue(pageOf([a, b, c]));
    mockedNotes.remove.mockResolvedValue();
    const restored = { ...b, title: 'restored' };
    mockedNotes.restore.mockResolvedValue(restored);
    const result = await renderNotes();

    await act(() => result.current.trashNote(b.id));
    expect(result.current.notes).toEqual([a, c]);

    await act(async () => {
      screen.getByRole('button', { name: 'Undo' }).click();
      await Promise.resolve();
    });
    await waitFor(() => expect(result.current.notes).toEqual([a, restored, c]));
    expect(mockedNotes.restore).toHaveBeenCalledWith(b.id);
    expect(result.current.total).toBe(3);
  });

  it('a failed Undo says so and leaves the list alone', async () => {
    const [a, b] = [buildNote(), buildNote()];
    mockedNotes.list.mockResolvedValue(pageOf([a, b]));
    mockedNotes.archive.mockResolvedValue({ ...a, isArchived: true });
    mockedNotes.unarchive.mockRejectedValue(apiError(0, 'NETWORK_ERROR', 'Offline'));
    const result = await renderNotes();

    await act(() => result.current.archiveNote(a.id));
    expect(screen.getByText('Note archived')).toBeInTheDocument();
    act(() => screen.getByRole('button', { name: 'Undo' }).click());

    expect(await screen.findByText('Could not undo. Offline')).toBeInTheDocument();
    expect(result.current.notes).toEqual([b]);
  });

  it('unarchive, restore and delete forever move the note out with their own message', async () => {
    const notes = [buildNote(), buildNote(), buildNote()];
    mockedNotes.list.mockResolvedValue(pageOf(notes));
    mockedNotes.unarchive.mockResolvedValue(notes[0]!);
    mockedNotes.restore.mockResolvedValue(notes[1]!);
    mockedNotes.deleteForever.mockResolvedValue();
    const result = await renderNotes();

    await act(() => result.current.unarchiveNote(notes[0]!.id));
    await act(() => result.current.restoreNote(notes[1]!.id));
    await act(() => result.current.deleteForever(notes[2]!.id));

    expect(result.current.notes).toEqual([]);
    for (const text of ['Note unarchived', 'Note restored', 'Note deleted forever']) {
      expect(screen.getByText(text)).toBeInTheDocument();
    }
    // Only archive and trash (and unarchive, which undoes archive) offer Undo.
    expect(screen.getAllByRole('button', { name: 'Undo' })).toHaveLength(1);
  });

  it('acts on a note that is not loaded (opened by link) without touching the list', async () => {
    const a = buildNote();
    mockedNotes.list.mockResolvedValue(pageOf([a]));
    mockedNotes.remove.mockResolvedValue();
    const result = await renderNotes();

    await act(() => result.current.trashNote('elsewhere'));

    expect(mockedNotes.remove).toHaveBeenCalledWith('elsewhere');
    expect(result.current.notes).toEqual([a]);
    expect(result.current.total).toBe(1);
  });

  it('setPinned flips the pin at once, keeps the server answer, and reverts on failure', async () => {
    const a = buildNote();
    mockedNotes.list.mockResolvedValue(pageOf([a]));
    const fromServer = { ...a, isPinned: true, updatedAt: 'server' };
    let answer: (note: typeof a) => void = () => undefined;
    mockedNotes.setPinned.mockReturnValueOnce(new Promise((resolve) => (answer = resolve)));
    const result = await renderNotes();

    let pending: Promise<unknown> = Promise.resolve();
    act(() => {
      pending = result.current.setPinned(a.id, true);
    });
    expect(result.current.notes[0]?.isPinned).toBe(true);
    await act(async () => {
      answer(fromServer);
      await pending;
    });
    expect(result.current.notes).toEqual([fromServer]);

    mockedNotes.setPinned.mockRejectedValueOnce(apiError(500, 'INTERNAL_ERROR', 'Boom'));
    await act(() => result.current.setPinned(a.id, false));
    expect(result.current.notes).toEqual([fromServer]);
    expect(await screen.findByText('Could not unpin the note. Boom')).toBeInTheDocument();
  });

  it('setPinned on a note that is not loaded pins it, then reloads the first page', async () => {
    const pinned = buildNote({ isPinned: true });
    mockedNotes.list.mockResolvedValueOnce(pageOf([])).mockResolvedValueOnce(pageOf([pinned]));
    mockedNotes.setPinned.mockResolvedValue(pinned);
    const result = await renderNotes();

    await act(() => result.current.setPinned(pinned.id, true));

    await waitFor(() => expect(result.current.notes).toEqual([pinned]));
    expect(mockedNotes.list).toHaveBeenCalledTimes(2);

    mockedNotes.setPinned.mockRejectedValue(apiError(404, 'NOTE_NOT_FOUND', 'Note not found'));
    await act(() => result.current.setPinned('gone', true));
    expect(await screen.findByText('Could not pin the note. Note not found')).toBeInTheDocument();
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

    it('emptyTrash clears the trash list and reports the count', async () => {
      mockedNotes.list.mockResolvedValue(pageOf([buildNote(), buildNote()]));
      mockedNotes.emptyTrash.mockResolvedValue(2);
      const { result } = renderQuery({ view: 'trash' });
      await waitFor(() => expect(result.current.status).toBe('ready'));

      let ok = false;
      await act(async () => {
        ok = await result.current.emptyTrash();
      });

      expect(ok).toBe(true);
      expect(result.current.notes).toEqual([]);
      expect(result.current.total).toBe(0);
      expect(screen.getByText('2 notes deleted forever')).toBeInTheDocument();
    });

    it('emptyTrash keeps the list when the server refuses', async () => {
      const notes = [buildNote()];
      mockedNotes.list.mockResolvedValue(pageOf(notes));
      mockedNotes.emptyTrash.mockRejectedValue(apiError(500, 'INTERNAL_ERROR', 'Boom'));
      const { result } = renderQuery({ view: 'trash' });
      await waitFor(() => expect(result.current.status).toBe('ready'));

      let ok = true;
      await act(async () => {
        ok = await result.current.emptyTrash();
      });

      expect(ok).toBe(false);
      expect(result.current.notes).toEqual(notes);
      expect(screen.getByText('Could not empty the trash. Boom')).toBeInTheDocument();
    });

    it('an Undo after switching pages leaves the new page’s list alone', async () => {
      const a = buildNote();
      const archived = buildNote({ isArchived: true });
      mockedNotes.list.mockResolvedValueOnce(pageOf([a])).mockResolvedValueOnce(pageOf([archived]));
      mockedNotes.archive.mockResolvedValue({ ...a, isArchived: true });
      mockedNotes.unarchive.mockResolvedValue(a);
      const { result, setQuery } = renderQuery({});
      await waitFor(() => expect(result.current.status).toBe('ready'));

      await act(() => result.current.archiveNote(a.id));
      setQuery({ view: 'archived' });
      await waitFor(() => expect(result.current.notes).toEqual([archived]));

      await act(async () => {
        screen.getByRole('button', { name: 'Undo' }).click();
        await Promise.resolve();
      });
      await waitFor(() => expect(mockedNotes.unarchive).toHaveBeenCalledWith(a.id));
      expect(result.current.notes).toEqual([archived]);
    });
  });

  it('useNotes throws outside the provider', () => {
    jest.spyOn(console, 'error').mockImplementation(() => undefined);
    expect(() => renderHook(() => useNotes())).toThrow(
      'useNotes must be used inside <NotesProvider>',
    );
  });
});
