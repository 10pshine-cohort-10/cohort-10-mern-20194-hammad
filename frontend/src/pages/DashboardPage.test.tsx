import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { authApi } from '../api/auth.api';
import { notesApi } from '../api/notes.api';
import { apiError, buildNote, demoUser, pageOf, renderAt } from '../test-utils/renderApp';

jest.mock('../api/auth.api');
jest.mock('../api/notes.api');
jest.mock('../components/editor/RichTextEditor', () =>
  jest.requireActual<typeof import('../test-utils/mockRichTextEditor')>(
    '../test-utils/mockRichTextEditor',
  ),
);
const mockedNotes = jest.mocked(notesApi);

async function openDashboard(): Promise<ReturnType<typeof userEvent.setup>> {
  jest.mocked(authApi).me.mockResolvedValue(demoUser);
  const user = userEvent.setup();
  renderAt('/');
  await screen.findByRole('heading', { name: 'Notes', level: 1 });
  return user;
}

describe('DashboardPage', () => {
  afterEach(() => jest.resetAllMocks());

  it('shows skeletons while loading', async () => {
    mockedNotes.list.mockReturnValue(new Promise(() => undefined));
    await openDashboard();

    expect(screen.getByTestId('notes-skeleton')).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent('Loading notes');
  });

  it('renders each note with its title, preview and date', async () => {
    mockedNotes.list.mockResolvedValue(
      pageOf([
        buildNote({ title: 'Groceries', content: '<p>Milk</p><p>Eggs</p>' }),
        buildNote({ title: '', content: '<p>No title here</p>' }),
      ]),
    );
    await openDashboard();

    const list = await screen.findByRole('list', { name: 'Notes' });
    const cards = within(list).getAllByRole('article');
    expect(cards).toHaveLength(2);
    expect(within(cards[0]!).getByRole('heading', { name: 'Groceries' })).toBeVisible();
    expect(cards[0]).toHaveTextContent('Milk');
    expect(within(cards[0]!).getByRole('time')).toHaveAttribute(
      'datetime',
      '2026-12-01T10:00:00.000Z',
    );
    // An untitled note still has an accessible name.
    expect(cards[1]).toHaveAccessibleName('Untitled note');
    expect(screen.getByRole('status')).toHaveTextContent('2 notes');
  });

  it('shows the empty state; its button and New note open the editor', async () => {
    mockedNotes.list.mockResolvedValue(pageOf([]));
    const user = await openDashboard();

    expect(await screen.findByRole('heading', { name: 'No notes yet' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Create your first note' }));
    expect(await screen.findByRole('dialog', { name: 'New note' })).toBeInTheDocument();
    await user.keyboard('{Escape}');

    await user.click(screen.getByRole('button', { name: 'New note' }));
    expect(await screen.findByRole('dialog', { name: 'New note' })).toBeInTheDocument();
  });

  it('shows an error with a working Try again button', async () => {
    mockedNotes.list.mockRejectedValueOnce(apiError(0, 'NETWORK_ERROR', 'Cannot reach the server'));
    const user = await openDashboard();

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('Your notes couldn’t be loaded');
    expect(alert).toHaveTextContent('Cannot reach the server');

    mockedNotes.list.mockResolvedValueOnce(pageOf([buildNote({ title: 'Back again' })]));
    await user.click(within(alert).getByRole('button', { name: 'Try again' }));
    expect(await screen.findByRole('heading', { name: 'Back again' })).toBeInTheDocument();
  });

  it('asks before deleting, and Cancel keeps the note', async () => {
    mockedNotes.list.mockResolvedValue(pageOf([buildNote({ title: 'Keep me' })]));
    const user = await openDashboard();

    await user.click(await screen.findByRole('button', { name: 'Delete note: Keep me' }));
    const dialog = screen.getByRole('dialog', { name: 'Delete this note?' });
    expect(dialog).toHaveTextContent('“Keep me” will move to the trash.');
    expect(within(dialog).getByRole('button', { name: 'Cancel' })).toHaveFocus();

    await user.click(within(dialog).getByRole('button', { name: 'Cancel' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(mockedNotes.remove).not.toHaveBeenCalled();
    expect(screen.getByRole('heading', { name: 'Keep me' })).toBeInTheDocument();
  });

  it('deletes after confirming', async () => {
    const note = buildNote({ title: 'Bye' });
    mockedNotes.list.mockResolvedValue(pageOf([note]));
    mockedNotes.remove.mockResolvedValue();
    const user = await openDashboard();

    await user.click(await screen.findByRole('button', { name: 'Delete note: Bye' }));
    await user.click(screen.getByRole('button', { name: 'Delete' }));

    expect(mockedNotes.remove).toHaveBeenCalledWith(note.id);
    expect(screen.queryByRole('heading', { name: 'Bye' })).not.toBeInTheDocument();
    expect(await screen.findByText('Note moved to trash')).toBeInTheDocument();
    expect(await screen.findByRole('heading', { name: 'No notes yet' })).toBeInTheDocument();
  });

  it('previews formatted note HTML, sanitized, with links as plain text', async () => {
    mockedNotes.list.mockResolvedValue(
      pageOf([
        buildNote({
          title: 'Rich',
          content:
            '<h2>Heading</h2><p><strong>bold</strong> <a href="https://a.test">link</a></p>' +
            '<img src=x onerror="alert(1)"><script>alert(1)</script>',
        }),
      ]),
    );
    await openDashboard();

    const card = await screen.findByRole('article', { name: 'Rich' });
    expect(card.querySelector('strong')).toHaveTextContent('bold');
    expect(card).toHaveTextContent('link');
    expect(card.querySelector('a[href="https://a.test"]')).toBeNull();
    expect(card.querySelector('img, script, [onerror]')).toBeNull();
    expect(within(card).getByRole('link', { name: 'Open note: Rich' })).toHaveAttribute(
      'href',
      expect.stringMatching(/^\/notes\/note-\d+$/),
    );
  });

  it('offers Load more while some notes are not loaded yet', async () => {
    mockedNotes.list
      .mockResolvedValueOnce(pageOf([buildNote({ title: 'First' })], 2))
      .mockResolvedValueOnce(pageOf([buildNote({ title: 'Second' })], 2, 2));
    const user = await openDashboard();

    await user.click(await screen.findByRole('button', { name: 'Load more notes' }));

    expect(await screen.findByRole('heading', { name: 'Second' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Load more notes' })).not.toBeInTheDocument();
  });
});
