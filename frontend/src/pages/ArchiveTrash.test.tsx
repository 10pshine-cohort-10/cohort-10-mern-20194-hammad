import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ReactElement } from 'react';
import { useLocation } from 'react-router';
import { App } from '../App';
import { authApi } from '../api/auth.api';
import { notesApi } from '../api/notes.api';
import { buildNote, demoUser, pageOf, renderAt } from '../test-utils/renderApp';
import type { Note } from '../types/models';
import type { NoteView } from '../utils/noteViews';

jest.mock('../api/auth.api');
jest.mock('../api/notes.api');
jest.mock('../components/editor/RichTextEditor', () =>
  jest.requireActual<typeof import('../test-utils/mockRichTextEditor')>(
    '../test-utils/mockRichTextEditor',
  ),
);
const mockedNotes = jest.mocked(notesApi);

/** Shows the current URL, so tests can check where the app went. */
function Where(): ReactElement {
  const { pathname, search } = useLocation();
  return <output data-testid="where">{pathname + search}</output>;
}

const where = (): string => screen.getByTestId('where').textContent ?? '';

/** Opens the app at `path`; the server lists these notes for each view. */
async function openAt(
  path: string,
  lists: Partial<Record<NoteView, Note[]>>,
  heading: string,
): Promise<ReturnType<typeof userEvent.setup>> {
  jest.mocked(authApi).me.mockResolvedValue(demoUser);
  mockedNotes.list.mockImplementation((_page, query = {}) => {
    const notes = lists[query.view ?? 'active'] ?? [];
    return Promise.resolve(pageOf(notes.filter((note) => note.title.includes(query.q ?? ''))));
  });
  const user = userEvent.setup();
  renderAt(
    path,
    <>
      <App />
      <Where />
    </>,
  );
  await screen.findByRole('heading', { name: heading, level: 1 });
  return user;
}

describe('Archive page', () => {
  afterEach(() => jest.resetAllMocks());

  const archived = buildNote({ title: 'Tax 2025', isArchived: true });

  it('lists archived notes from the sidebar link', async () => {
    const user = await openAt(
      '/',
      { active: [buildNote({ title: 'Today' })], archived: [archived] },
      'Notes',
    );

    await user.click(screen.getByRole('link', { name: 'Archive' }));
    expect(await screen.findByRole('heading', { name: 'Archive', level: 1 })).toBeInTheDocument();
    expect(await screen.findByRole('heading', { name: 'Tax 2025' })).toBeInTheDocument();
    expect(mockedNotes.list).toHaveBeenLastCalledWith(1, { view: 'archived' });
    expect(screen.queryByRole('heading', { name: 'Today' })).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Archive' })).toHaveAttribute('aria-current', 'page');
  });

  it('says when the archive is empty', async () => {
    await openAt('/archive', {}, 'Archive');
    expect(await screen.findByRole('heading', { name: 'No archived notes' })).toBeInTheDocument();
  });

  it('unarchives a note, with Undo', async () => {
    mockedNotes.unarchive.mockResolvedValue({ ...archived, isArchived: false });
    mockedNotes.archive.mockResolvedValue(archived);
    const user = await openAt('/archive', { archived: [archived] }, 'Archive');

    const card = await screen.findByRole('article', { name: 'Tax 2025' });
    // Archived notes can't be pinned from here.
    expect(within(card).queryByRole('button', { name: /^Pin/ })).not.toBeInTheDocument();
    await user.click(within(card).getByRole('button', { name: 'Unarchive: Tax 2025' }));

    expect(mockedNotes.unarchive).toHaveBeenCalledWith(archived.id);
    expect(await screen.findByText('Note unarchived')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Undo' }));
    expect(mockedNotes.archive).toHaveBeenCalledWith(archived.id);
    expect(await screen.findByRole('heading', { name: 'Tax 2025' })).toBeInTheDocument();
  });

  it('opens a note in the editor over the archive, and closes back to it', async () => {
    const user = await openAt('/archive', { archived: [archived] }, 'Archive');

    await user.click(await screen.findByRole('link', { name: 'Open note: Tax 2025' }));
    expect(where()).toBe(`/archive/notes/${archived.id}`);
    const editor = await screen.findByRole('dialog', { name: 'Edit note' });
    expect(within(editor).getByRole('button', { name: 'Unarchive: Tax 2025' })).toBeVisible();

    await user.click(within(editor).getByRole('button', { name: 'Cancel' }));
    await waitFor(() => expect(where()).toBe('/archive'));
  });

  it('searches the archive, not the dashboard', async () => {
    const user = await openAt('/archive', { archived: [archived] }, 'Archive');
    await screen.findByRole('heading', { name: 'Tax 2025' });

    await user.type(screen.getByRole('searchbox', { name: 'Search notes' }), 'zzz{Enter}');

    await waitFor(() => expect(where()).toBe('/archive?q=zzz'));
    expect(await screen.findByRole('heading', { name: 'No results for “zzz”' })).toBeVisible();
    await user.click(screen.getByRole('button', { name: 'Show all notes' }));
    await waitFor(() => expect(where()).toBe('/archive'));
  });
});

describe('Trash page', () => {
  afterEach(() => jest.resetAllMocks());

  const trashedAt = '2026-12-20T10:00:00.000Z';
  const draft = buildNote({ title: 'Draft', trashedAt, daysUntilPurge: 12 });
  const last = buildNote({ title: 'Last day', trashedAt, daysUntilPurge: 1 });

  it('lists trashed notes with their countdown; they do not open', async () => {
    await openAt('/trash', { trash: [draft, last] }, 'Trash');

    const card = await screen.findByRole('article', { name: 'Draft' });
    expect(card).toHaveTextContent('Deleted in 12 days');
    expect(screen.getByRole('article', { name: 'Last day' })).toHaveTextContent('Deleted in 1 day');
    expect(within(card).queryByRole('link')).not.toBeInTheDocument();
    expect(mockedNotes.list).toHaveBeenCalledWith(1, { view: 'trash' });
  });

  it('restores a note', async () => {
    mockedNotes.restore.mockResolvedValue({ ...draft, trashedAt: null });
    const user = await openAt('/trash', { trash: [draft] }, 'Trash');

    await user.click(await screen.findByRole('button', { name: 'Restore: Draft' }));

    expect(mockedNotes.restore).toHaveBeenCalledWith(draft.id);
    expect(await screen.findByText('Note restored')).toBeInTheDocument();
    expect(await screen.findByRole('heading', { name: 'The trash is empty' })).toBeVisible();
  });

  it('asks before deleting a note forever', async () => {
    mockedNotes.deleteForever.mockResolvedValue();
    const user = await openAt('/trash', { trash: [draft] }, 'Trash');

    await user.click(await screen.findByRole('button', { name: 'Delete forever: Draft' }));
    const dialog = screen.getByRole('dialog', { name: 'Delete this note forever?' });
    expect(dialog).toHaveTextContent('“Draft” will be deleted for good.');
    await user.click(within(dialog).getByRole('button', { name: 'Cancel' }));
    expect(mockedNotes.deleteForever).not.toHaveBeenCalled();

    await user.click(screen.getByRole('button', { name: 'Delete forever: Draft' }));
    await user.click(screen.getByRole('button', { name: 'Delete forever' }));
    expect(mockedNotes.deleteForever).toHaveBeenCalledWith(draft.id);
    expect(await screen.findByText('Note deleted forever')).toBeInTheDocument();
  });

  it('empties the trash after confirming', async () => {
    mockedNotes.emptyTrash.mockResolvedValue(2);
    const user = await openAt('/trash', { trash: [draft, last] }, 'Trash');
    await screen.findByRole('article', { name: 'Draft' });

    await user.click(screen.getByRole('button', { name: 'Empty trash' }));
    const dialog = screen.getByRole('dialog', { name: 'Empty the trash?' });
    expect(dialog).toHaveTextContent('All 2 notes in the trash will be deleted for good.');
    await user.click(within(dialog).getByRole('button', { name: 'Empty trash' }));

    expect(mockedNotes.emptyTrash).toHaveBeenCalledTimes(1);
    expect(await screen.findByText('2 notes deleted forever')).toBeInTheDocument();
    expect(await screen.findByRole('heading', { name: 'The trash is empty' })).toBeVisible();
    expect(screen.getByRole('button', { name: 'Empty trash' })).toBeDisabled();
  });

  it('cannot be emptied while searching, since that would delete more than is shown', async () => {
    await openAt('/trash?q=Dra', { trash: [draft, last] }, 'Trash');
    // The title is split by the search highlight, so find the card by its button.
    await screen.findByRole('button', { name: 'Restore: Draft' });
    expect(screen.getByRole('button', { name: 'Empty trash' })).toBeDisabled();
  });

  it('sends a trashed note opened by link to the trash', async () => {
    mockedNotes.get.mockResolvedValue(draft);
    await openAt(`/notes/${draft.id}`, {}, 'Notes');

    expect(
      await screen.findByText('That note is in the trash. Restore it to edit it.'),
    ).toBeInTheDocument();
    await waitFor(() => expect(where()).toBe('/trash'));
  });
});
