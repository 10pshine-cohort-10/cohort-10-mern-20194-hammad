import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { authApi } from '../../api/auth.api';
import { notesApi } from '../../api/notes.api';
import { apiError, buildNote, demoUser, pageOf, renderAt } from '../../test-utils/renderApp';
import type { Note } from '../../types/models';

jest.mock('../../api/auth.api');
jest.mock('../../api/notes.api');
jest.mock('./RichTextEditor', () =>
  jest.requireActual<typeof import('../../test-utils/mockRichTextEditor')>(
    '../../test-utils/mockRichTextEditor',
  ),
);
const mockedNotes = jest.mocked(notesApi);

/** Opens the app at `path` with these notes on the server. */
async function openAt(
  path: string,
  notes: Note[] = [],
): Promise<ReturnType<typeof userEvent.setup>> {
  jest.mocked(authApi).me.mockResolvedValue(demoUser);
  mockedNotes.list.mockResolvedValue(pageOf(notes));
  const user = userEvent.setup();
  renderAt(path);
  await screen.findByRole('heading', { name: 'Notes', level: 1 });
  return user;
}

const dialog = (): HTMLElement => screen.getByRole('dialog', { name: /note/i });

describe('NoteEditorModal', () => {
  afterEach(() => jest.resetAllMocks());

  it('creates a note from "Take a note…" and goes back to the dashboard', async () => {
    const user = await openAt('/');
    mockedNotes.create.mockResolvedValue(buildNote({ title: 'Plan', contentText: 'Step one' }));

    await user.click(screen.getByRole('link', { name: 'Take a note…' }));
    const editor = await screen.findByRole('dialog', { name: 'New note' });
    const title = within(editor).getByRole('textbox', { name: 'Title' });
    expect(title).toHaveFocus();

    await user.type(title, ' Plan ');
    await user.type(within(editor).getByRole('textbox', { name: 'Note' }), '<p>Step one</p>');
    await user.click(within(editor).getByRole('button', { name: 'Save' }));

    expect(mockedNotes.create).toHaveBeenCalledWith({ title: 'Plan', content: '<p>Step one</p>' });
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(screen.getByText('Note saved')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Plan' })).toBeInTheDocument();
  });

  it('opens an existing note from its card and saves the edit', async () => {
    const note = buildNote({ title: 'Groceries', content: '<p>Milk</p>' });
    const user = await openAt('/', [note]);
    mockedNotes.update.mockResolvedValue({ ...note, title: 'Groceries v2' });

    await user.click(await screen.findByRole('link', { name: 'Open note: Groceries' }));
    const editor = await screen.findByRole('dialog', { name: 'Edit note' });
    expect(within(editor).getByRole('textbox', { name: 'Note' })).toHaveValue('<p>Milk</p>');

    const title = within(editor).getByRole('textbox', { name: 'Title' });
    await user.clear(title);
    await user.type(title, 'Groceries v2');
    await user.click(within(editor).getByRole('button', { name: 'Save' }));

    expect(mockedNotes.update).toHaveBeenCalledWith(note.id, {
      title: 'Groceries v2',
      content: '<p>Milk</p>',
    });
    expect(await screen.findByRole('heading', { name: 'Groceries v2' })).toBeInTheDocument();
  });

  it('closes at once when nothing changed (Save, Cancel, Esc)', async () => {
    const note = buildNote({ title: 'Same' });
    const user = await openAt(`/notes/${note.id}`, [note]);

    await user.click(
      within(await screen.findByRole('dialog', { name: 'Edit note' })).getByRole('button', {
        name: 'Save',
      }),
    );
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(mockedNotes.update).not.toHaveBeenCalled();

    await user.click(screen.getByRole('link', { name: 'Open note: Same' }));
    await user.click(
      within(await screen.findByRole('dialog', { name: 'Edit note' })).getByRole('button', {
        name: 'Cancel',
      }),
    );
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();

    await user.click(screen.getByRole('link', { name: 'Open note: Same' }));
    await screen.findByRole('dialog', { name: 'Edit note' });
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('asks before discarding unsaved changes', async () => {
    const user = await openAt('/notes/new');
    const editor = await screen.findByRole('dialog', { name: 'New note' });
    await user.type(within(editor).getByRole('textbox', { name: 'Title' }), 'Draft');

    await user.click(within(editor).getByRole('button', { name: 'Cancel' }));
    const confirm = screen.getByRole('dialog', { name: 'Discard changes?' });
    expect(within(confirm).getByRole('button', { name: 'Keep editing' })).toHaveFocus();

    await user.click(within(confirm).getByRole('button', { name: 'Keep editing' }));
    expect(screen.queryByRole('dialog', { name: 'Discard changes?' })).not.toBeInTheDocument();
    expect(within(dialog()).getByRole('textbox', { name: 'Title' })).toHaveValue('Draft');

    await user.click(within(dialog()).getByRole('button', { name: 'Close dialog' }));
    await user.click(screen.getByRole('button', { name: 'Discard' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(mockedNotes.create).not.toHaveBeenCalled();
  });

  it('saves with Ctrl+S from inside the dialog', async () => {
    const user = await openAt('/notes/new');
    mockedNotes.create.mockResolvedValue(buildNote({ title: 'Quick' }));
    const title = within(await screen.findByRole('dialog', { name: 'New note' })).getByRole(
      'textbox',
      { name: 'Title' },
    );

    await user.type(title, 'Quick');
    fireEvent.keyDown(within(dialog()).getByRole('textbox', { name: 'Note' }), {
      key: 's',
      ctrlKey: true,
    });

    await waitFor(() =>
      expect(mockedNotes.create).toHaveBeenCalledWith({ title: 'Quick', content: '' }),
    );
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  });

  it('refuses to save an empty note, and shows a server error without closing', async () => {
    const user = await openAt('/notes/new');
    const editor = await screen.findByRole('dialog');

    await user.click(within(editor).getByRole('button', { name: 'Save' }));
    expect(within(editor).getByRole('alert')).toHaveTextContent('Add a title or some text first.');
    expect(mockedNotes.create).not.toHaveBeenCalled();

    mockedNotes.create.mockRejectedValue(apiError(500, 'INTERNAL_ERROR', 'Server is down'));
    await user.type(within(editor).getByRole('textbox', { name: 'Title' }), 'T');
    expect(within(editor).queryByRole('alert')).not.toBeInTheDocument();
    await user.click(within(editor).getByRole('button', { name: 'Save' }));

    expect(await within(editor).findByRole('alert')).toHaveTextContent('Server is down');
    expect(within(editor).getByRole('button', { name: 'Save' })).toBeEnabled();
  });

  it('opens /notes/:id after a refresh by fetching a note that is not loaded', async () => {
    const note = buildNote({ title: 'Deep link', content: '<p>Far away</p>' });
    mockedNotes.get.mockResolvedValue(note);
    await openAt(`/notes/${note.id}`, []);

    const editor = await screen.findByRole('dialog', { name: 'Edit note' });
    expect(mockedNotes.get).toHaveBeenCalledWith(note.id);
    expect(within(editor).getByRole('textbox', { name: 'Title' })).toHaveValue('Deep link');
  });

  it('goes back to the dashboard with a message when the note does not exist', async () => {
    mockedNotes.get.mockRejectedValue(apiError(404, 'NOTE_NOT_FOUND', 'Note not found'));
    await openAt('/notes/0123456789abcdef01234567', []);

    expect(await screen.findByText('That note doesn’t exist or was deleted.')).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  });

  it('says so when a note cannot be opened for another reason', async () => {
    mockedNotes.get.mockRejectedValue(apiError(0, 'NETWORK_ERROR', 'Offline'));
    await openAt('/notes/0123456789abcdef01234567', []);

    expect(await screen.findByText('Could not open the note.')).toBeInTheDocument();
  });

  it('pins from the editor and stays open', async () => {
    const note = buildNote({ title: 'Plan' });
    const user = await openAt('/', [note]);
    mockedNotes.setPinned.mockResolvedValue({ ...note, isPinned: true });

    await user.click(await screen.findByRole('link', { name: 'Open note: Plan' }));
    const editor = await screen.findByRole('dialog', { name: 'Edit note' });
    await user.click(within(editor).getByRole('button', { name: 'Pin note: Plan' }));

    expect(mockedNotes.setPinned).toHaveBeenCalledWith(note.id, true);
    await waitFor(() =>
      expect(within(editor).getByRole('button', { name: 'Pin note: Plan' })).toHaveAttribute(
        'aria-pressed',
        'true',
      ),
    );
    expect(dialog()).toBeInTheDocument();
  });

  it('archives from the editor, saving unsaved changes first, then closes', async () => {
    const note = buildNote({ title: 'Plan' });
    const user = await openAt('/', [note]);
    mockedNotes.update.mockResolvedValue({ ...note, title: 'Plan v2' });
    mockedNotes.archive.mockResolvedValue({ ...note, isArchived: true });

    await user.click(await screen.findByRole('link', { name: 'Open note: Plan' }));
    const editor = await screen.findByRole('dialog', { name: 'Edit note' });
    await user.type(within(editor).getByRole('textbox', { name: 'Title' }), ' v2');
    await user.click(within(editor).getByRole('button', { name: 'Archive: Plan' }));

    await waitFor(() => expect(mockedNotes.archive).toHaveBeenCalledWith(note.id));
    expect(mockedNotes.update).toHaveBeenCalledWith(note.id, {
      title: 'Plan v2',
      content: note.content,
    });
    expect(mockedNotes.update.mock.invocationCallOrder[0]).toBeLessThan(
      mockedNotes.archive.mock.invocationCallOrder[0]!,
    );
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(await screen.findByText('Note archived')).toBeInTheDocument();
  });

  it('does not trash from the editor when the unsaved changes cannot be saved', async () => {
    const note = buildNote({ title: 'Plan' });
    const user = await openAt('/', [note]);
    mockedNotes.update.mockRejectedValue(apiError(500, 'INTERNAL_ERROR', 'Server error'));

    await user.click(await screen.findByRole('link', { name: 'Open note: Plan' }));
    const editor = await screen.findByRole('dialog', { name: 'Edit note' });
    await user.type(within(editor).getByRole('textbox', { name: 'Title' }), '!');
    await user.click(within(editor).getByRole('button', { name: 'Delete: Plan' }));

    expect(await within(editor).findByRole('alert')).toHaveTextContent('Server error');
    expect(mockedNotes.remove).not.toHaveBeenCalled();

    // An emptied note can't be saved, so it isn't trashed either.
    const title = within(editor).getByRole('textbox', { name: 'Title' });
    await user.clear(title);
    await user.clear(within(editor).getByRole('textbox', { name: 'Note' }));
    await user.click(within(editor).getByRole('button', { name: 'Delete: Plan' }));
    expect(within(editor).getByRole('alert')).toHaveTextContent('Add a title or some text first.');
    expect(mockedNotes.remove).not.toHaveBeenCalled();
  });

  it('colours the note from the editor, and the dialog takes the colour', async () => {
    const note = buildNote({ title: 'Plan' });
    const user = await openAt('/', [note]);
    mockedNotes.update.mockResolvedValue({ ...note, color: 'pink' });

    await user.click(await screen.findByRole('link', { name: 'Open note: Plan' }));
    const editor = await screen.findByRole('dialog', { name: 'Edit note' });
    expect(editor).toHaveAttribute('data-note-color', 'default');

    await user.click(within(editor).getByRole('button', { name: 'Colour: Plan' }));
    // The palette opens above the dialog, outside it.
    await user.click(screen.getByRole('radio', { name: 'Pink' }));

    expect(mockedNotes.update).toHaveBeenCalledWith(note.id, { color: 'pink' });
    await waitFor(() => expect(dialog()).toHaveAttribute('data-note-color', 'pink'));
    expect(dialog()).toBeInTheDocument();
  });

  it('colours a note opened by link that is not in the list', async () => {
    const note = buildNote({ title: 'Far' });
    mockedNotes.get.mockResolvedValue(note);
    mockedNotes.update.mockResolvedValue({ ...note, color: 'teal' });
    const user = await openAt(`/notes/${note.id}`, []);

    const editor = await screen.findByRole('dialog', { name: 'Edit note' });
    await user.click(within(editor).getByRole('button', { name: 'Colour: Far' }));
    await user.click(screen.getByRole('radio', { name: 'Teal' }));

    await waitFor(() => expect(dialog()).toHaveAttribute('data-note-color', 'teal'));
    await user.click(within(dialog()).getByRole('button', { name: 'Colour: Far' }));
    expect(screen.getByRole('radio', { name: 'Teal' })).toBeChecked();
  });
});
