import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { authApi } from '../api/auth.api';
import { labelsApi } from '../api/labels.api';
import { notesApi } from '../api/notes.api';
import { writes } from '../api/client';
import { lastSocket } from '../test-utils/fakeSocket';
import { apiError, buildNote, demoUser, pageOf, renderAt } from '../test-utils/renderApp';
import type { Label, Note } from '../types/models';
import { REFRESH_DELAY_MS } from './useNoteSync';

jest.mock('../api/auth.api');
jest.mock('../api/notes.api');
jest.mock('../components/editor/RichTextEditor', () =>
  jest.requireActual<typeof import('../test-utils/mockRichTextEditor')>(
    '../test-utils/mockRichTextEditor',
  ),
);
jest.setTimeout(15_000);

const mockedNotes = jest.mocked(notesApi);
const work: Label = { id: 'l1', name: 'Work' };
const receive: ReturnType<typeof lastSocket>['receive'] = (...args) =>
  act(() => lastSocket().receive(...args));
const titles = (): (string | null)[] =>
  screen.queryAllByRole('article').map((card) => within(card).getByRole('heading').textContent);

async function openAt(path: string, notes: Note[], total?: number): Promise<void> {
  jest.mocked(authApi).me.mockResolvedValue(demoUser);
  mockedNotes.dueReminders.mockResolvedValue({ notes: [], checkedAt: 'now' });
  mockedNotes.list.mockResolvedValue(pageOf(notes, total));
  renderAt(path);
  await waitFor(() => expect(titles()).toHaveLength(notes.length));
}

/** Longer than the delay before a refresh. */
const afterRefresh = (): Promise<void> =>
  act(() => new Promise<void>((resolve) => setTimeout(resolve, REFRESH_DELAY_MS + 50)));

afterEach(() => {
  jest.restoreAllMocks();
  jest.resetAllMocks();
});

describe('Changes made in another tab', () => {
  it('show at once, without loading the list again', async () => {
    const [a, b] = [buildNote({ title: 'A' }), buildNote({ title: 'B' })];
    await openAt('/', [a, b]);

    receive('note:created', { note: buildNote({ title: 'New' }) });
    expect(titles()).toEqual(['New', 'A', 'B']);
    receive('note:updated', { note: { ...a, title: 'A2' } });
    receive('note:deleted', { noteId: b.id, permanent: false });
    expect(titles()).toEqual(['New', 'A2']);

    await afterRefresh();
    expect(mockedNotes.list).toHaveBeenCalledTimes(1);
  });

  it('ask for the list once when only the server knows it, and keep it if that fails', async () => {
    const a = buildNote({ title: 'A' });
    await openAt('/', [a]);
    mockedNotes.list.mockResolvedValue(pageOf([buildNote({ title: 'Imported' }), a]));
    receive('notes:changed', {});
    receive('note:restored', { note: buildNote() });
    await waitFor(() => expect(titles()).toEqual(['Imported', 'A']));
    expect(mockedNotes.list).toHaveBeenCalledTimes(2);

    mockedNotes.list.mockRejectedValueOnce(apiError(0, 'NETWORK_ERROR', 'Offline'));
    receive('notes:changed', {});
    await afterRefresh();
    expect(mockedNotes.list).toHaveBeenCalledTimes(3);
    expect(titles()).toEqual(['Imported', 'A']);
  });

  it('refresh every loaded page after being offline, and the labels', async () => {
    const [a, b] = [buildNote({ title: 'A' }), buildNote({ title: 'B' })];
    await openAt('/', [a], 2);
    mockedNotes.list.mockResolvedValueOnce(pageOf([b], 2, 2));
    await userEvent.click(screen.getByRole('button', { name: /load more/i }));
    await waitFor(() => expect(titles()).toEqual(['A', 'B']));

    mockedNotes.list.mockImplementation((page) =>
      Promise.resolve(pageOf([page === 1 ? { ...a, title: 'A2' } : b], 2, page)),
    );
    jest.mocked(labelsApi).list.mockResolvedValue([work]);
    act(() => {
      lastSocket().happen('disconnect', 'transport close');
      lastSocket().happen('connect');
    });
    await waitFor(() => expect(titles()).toEqual(['A2', 'B']));
    expect(await screen.findByRole('link', { name: 'Work' })).toBeInTheDocument();
  });

  it('an answer from before a change made here is not used', async () => {
    const a = buildNote({ title: 'A' });
    await openAt('/', [a]);
    const count = jest.spyOn(writes, 'count').mockReturnValue(0);
    mockedNotes.list
      .mockImplementationOnce(() => {
        // This tab starts a change while the list is on its way.
        count.mockReturnValue(1);
        return Promise.resolve(pageOf([buildNote({ title: 'Stale' })]));
      })
      .mockResolvedValue(pageOf([buildNote({ title: 'Fresh' })]));
    receive('notes:changed', {});
    await waitFor(() => expect(titles()).toEqual(['Fresh']));
    expect(mockedNotes.list).toHaveBeenCalledTimes(3);
  });

  it('labels appear, get new names and disappear, on the notes too', async () => {
    jest.mocked(labelsApi).list.mockResolvedValue([work]);
    await openAt('/', [buildNote({ title: 'A', labels: [work] })]);
    const card = screen.getByRole('article', { name: 'A' });
    const sidebar = within(screen.getByRole('navigation', { name: 'Main' }));
    expect(await sidebar.findByRole('link', { name: 'Work' })).toBeInTheDocument();

    receive('label:changed', { action: 'created', label: { id: 'l2', name: 'Home' } });
    expect(sidebar.getByRole('link', { name: 'Home' })).toBeInTheDocument();
    receive('label:changed', { action: 'renamed', label: { id: 'l1', name: 'Office' } });
    expect(within(card).getByText('Office')).toBeInTheDocument();
    receive('label:changed', { action: 'deleted', labelId: 'l1' });
    expect(within(card).queryByText('Office')).not.toBeInTheDocument();
  });
});

describe('An open note that changes in another tab', () => {
  it('shows the new version if there are no unsaved changes', async () => {
    const note = buildNote({ title: 'Plan' });
    await openAt(`/notes/${note.id}`, [note]);
    const title = await screen.findByRole('textbox', { name: 'Title' });

    receive('note:updated', { note: { ...note, title: 'New plan' } });
    expect(title).toHaveValue('New plan');
    expect(screen.queryByText(/changed in another tab/)).not.toBeInTheDocument();

    // Nothing to discard, so it closes at once.
    await userEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('keeps unsaved changes, and says that saving replaces the other version', async () => {
    const note = buildNote({ title: 'Plan' });
    await openAt(`/notes/${note.id}`, [note]);
    const title = await screen.findByRole('textbox', { name: 'Title' });
    await userEvent.type(title, ' B');

    receive('note:updated', { note: { ...note, color: 'red' } });
    expect(screen.queryByText(/changed in another tab/)).not.toBeInTheDocument();
    receive('note:updated', { note: { ...note, title: 'Theirs' } });
    expect(title).toHaveValue('Plan B');
    expect(screen.getByText(/changed in another tab/)).toBeInTheDocument();
  });

  it('also when the note is not in the list', async () => {
    const note = buildNote({ title: 'Archived', isArchived: true });
    mockedNotes.get.mockResolvedValue(note);
    await openAt(`/notes/${note.id}`, []);
    const title = await screen.findByRole('textbox', { name: 'Title' });
    receive('note:updated', { note: { ...note, title: 'Changed' } });
    expect(title).toHaveValue('Changed');
  });
});
