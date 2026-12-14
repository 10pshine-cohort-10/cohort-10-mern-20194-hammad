import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { authApi } from '../api/auth.api';
import { notesApi } from '../api/notes.api';
import { apiError, buildNote, demoUser, pageOf, renderAt } from '../test-utils/renderApp';

jest.mock('../api/auth.api');
jest.mock('../api/notes.api');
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
        buildNote({ title: 'Groceries', contentText: 'Milk\nEggs' }),
        buildNote({ title: '', contentText: 'No title here' }),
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

  it('shows the empty state, whose button opens the quick-add bar', async () => {
    mockedNotes.list.mockResolvedValue(pageOf([]));
    const user = await openDashboard();

    expect(await screen.findByRole('heading', { name: 'No notes yet' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Create your first note' }));
    await waitFor(() => expect(screen.getByRole('textbox', { name: 'Title' })).toHaveFocus());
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
    expect(dialog).toHaveTextContent('“Keep me” will be deleted permanently.');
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
    expect(await screen.findByText('Note deleted')).toBeInTheDocument();
    expect(await screen.findByRole('heading', { name: 'No notes yet' })).toBeInTheDocument();
  });

  it('adds a note from the quick-add bar', async () => {
    mockedNotes.list.mockResolvedValue(pageOf([]));
    mockedNotes.create.mockResolvedValue(buildNote({ title: 'Ideas', contentText: 'One' }));
    const user = await openDashboard();

    await user.click(screen.getByRole('button', { name: 'Take a note…' }));
    const form = screen.getByRole('form', { name: 'New note' });
    const save = within(form).getByRole('button', { name: 'Save' });
    expect(save).toBeDisabled();

    await user.type(within(form).getByRole('textbox', { name: 'Title' }), ' Ideas ');
    await user.type(within(form).getByRole('textbox', { name: 'Note' }), 'One{Enter}<two>');
    await user.click(save);

    expect(mockedNotes.create).toHaveBeenCalledWith({
      title: 'Ideas',
      content: '<p>One</p><p>&lt;two&gt;</p>',
    });
    expect(await screen.findByRole('heading', { name: 'Ideas' })).toBeInTheDocument();
    expect(screen.getByText('Note saved')).toBeInTheDocument();
    // The bar collapses again.
    expect(screen.getByRole('button', { name: 'Take a note…' })).toBeInTheDocument();
  });

  it('keeps the quick-add text when saving fails, and Esc closes an empty bar', async () => {
    mockedNotes.list.mockResolvedValue(pageOf([]));
    mockedNotes.create.mockRejectedValue(apiError(400, 'NOTE_EMPTY', 'Server said no'));
    const user = await openDashboard();

    await user.click(screen.getByRole('button', { name: 'New note' }));
    const title = await screen.findByRole('textbox', { name: 'Title' });
    await user.type(title, 'Draft');
    await user.click(screen.getByRole('button', { name: 'Save' }));

    expect(await screen.findByText('Server said no')).toBeInTheDocument();
    expect(title).toHaveValue('Draft');

    // Esc only closes the bar when it is empty.
    await user.keyboard('{Escape}');
    expect(screen.getByRole('form', { name: 'New note' })).toBeInTheDocument();
    await user.clear(title);
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('form', { name: 'New note' })).not.toBeInTheDocument();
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
