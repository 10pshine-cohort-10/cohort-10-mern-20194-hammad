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

  it('Delete moves the note to the trash at once, and Undo brings it back', async () => {
    const note = buildNote({ title: 'Bye' });
    mockedNotes.list.mockResolvedValue(pageOf([note]));
    mockedNotes.remove.mockResolvedValue();
    mockedNotes.restore.mockResolvedValue(note);
    const user = await openDashboard();

    await user.click(await screen.findByRole('button', { name: 'Delete: Bye' }));

    expect(mockedNotes.remove).toHaveBeenCalledWith(note.id);
    expect(screen.queryByRole('heading', { name: 'Bye' })).not.toBeInTheDocument();
    expect(await screen.findByText('Note moved to trash')).toBeInTheDocument();
    expect(await screen.findByRole('heading', { name: 'No notes yet' })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Undo' }));
    expect(mockedNotes.restore).toHaveBeenCalledWith(note.id);
    expect(await screen.findByRole('heading', { name: 'Bye' })).toBeInTheDocument();
  });

  it('pinned notes get their own section above the others', async () => {
    const plan = buildNote({ title: 'Plan', isPinned: true });
    const idea = buildNote({ title: 'Idea' });
    mockedNotes.list.mockResolvedValue(pageOf([plan, idea]));
    mockedNotes.setPinned.mockImplementation((id, isPinned) =>
      Promise.resolve({ ...(id === plan.id ? plan : idea), isPinned }),
    );
    const user = await openDashboard();

    const pinned = await screen.findByRole('list', { name: 'Pinned notes' });
    expect(within(pinned).getByRole('heading', { name: 'Plan', level: 3 })).toBeInTheDocument();
    const others = screen.getByRole('list', { name: 'Other notes' });
    expect(within(others).getByRole('heading', { name: 'Idea' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Pinned', level: 2 })).toBeInTheDocument();

    const pin = within(pinned).getByRole('button', { name: 'Pin note: Plan' });
    expect(pin).toHaveAttribute('aria-pressed', 'true');
    await user.click(pin);
    expect(mockedNotes.setPinned).toHaveBeenCalledWith(plan.id, false);

    // No pinned notes left: one plain grid again.
    expect(await screen.findByRole('list', { name: 'Notes' })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Pinned' })).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Pin note: Idea' }));
    expect(mockedNotes.setPinned).toHaveBeenLastCalledWith(idea.id, true);
    expect(await screen.findByRole('list', { name: 'Pinned notes' })).toHaveTextContent('Idea');
  });

  it('Archive removes the note with an Undo toast', async () => {
    const note = buildNote({ title: 'Old plan' });
    mockedNotes.list.mockResolvedValue(pageOf([note]));
    mockedNotes.archive.mockResolvedValue({ ...note, isArchived: true });
    mockedNotes.unarchive.mockResolvedValue(note);
    const user = await openDashboard();

    await user.click(await screen.findByRole('button', { name: 'Archive: Old plan' }));
    expect(mockedNotes.archive).toHaveBeenCalledWith(note.id);
    expect(await screen.findByText('Note archived')).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Old plan' })).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Undo' }));
    expect(await screen.findByRole('heading', { name: 'Old plan' })).toBeInTheDocument();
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
