import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { authApi } from '../../api/auth.api';
import { notesApi } from '../../api/notes.api';
import { apiError, buildNote, demoUser, pageOf, renderAt } from '../../test-utils/renderApp';
import type { Note } from '../../types/models';

jest.mock('../../api/auth.api');
jest.mock('../../api/notes.api');

const mockedNotes = jest.mocked(notesApi);

async function openAt(path: string, notes: Note[]): Promise<ReturnType<typeof userEvent.setup>> {
  jest.mocked(authApi).me.mockResolvedValue(demoUser);
  mockedNotes.list.mockResolvedValue(pageOf(notes));
  const user = userEvent.setup();
  renderAt(path);
  await screen.findByRole('article', { name: notes[0]?.title });
  return user;
}

describe('Note colours', () => {
  afterEach(() => jest.resetAllMocks());

  it('picks a colour from the palette; the card shows it at once', async () => {
    const note = buildNote({ title: 'Ideas' });
    mockedNotes.update.mockResolvedValue({ ...note, color: 'teal' });
    const user = await openAt('/', [note]);

    await user.click(screen.getByRole('button', { name: 'Colour: Ideas' }));
    const palette = screen.getByRole('radiogroup', { name: 'Note colour' });
    const radios = within(palette).getAllByRole('radio');
    expect(radios).toHaveLength(11);
    expect(within(palette).getByRole('radio', { name: 'No colour' })).toHaveAttribute(
      'aria-checked',
      'true',
    );
    // The chosen colour has focus; the arrow keys move through the swatches.
    expect(radios[0]).toHaveFocus();
    await user.keyboard('{ArrowRight}');
    expect(within(palette).getByRole('radio', { name: 'Red' })).toHaveFocus();
    await user.keyboard('{ArrowLeft}{ArrowLeft}');
    expect(within(palette).getByRole('radio', { name: 'Grey' })).toHaveFocus();

    await user.click(within(palette).getByRole('radio', { name: 'Teal' }));

    expect(mockedNotes.update).toHaveBeenCalledWith(note.id, { color: 'teal' });
    expect(screen.queryByRole('radiogroup')).not.toBeInTheDocument();
    expect(screen.getByRole('article', { name: 'Ideas' })).toHaveAttribute(
      'data-note-color',
      'teal',
    );
    expect(screen.getByRole('button', { name: 'Colour: Ideas' })).toHaveFocus();
  });

  it('goes back to the old colour if the server refuses', async () => {
    const note = buildNote({ title: 'Ideas', color: 'yellow' });
    mockedNotes.update.mockRejectedValue(apiError(500, 'INTERNAL_ERROR', 'Boom'));
    const user = await openAt('/', [note]);

    await user.click(screen.getByRole('button', { name: 'Colour: Ideas' }));
    await user.click(screen.getByRole('radio', { name: 'Blue' }));

    expect(await screen.findByText('Could not change the colour. Boom')).toBeInTheDocument();
    expect(screen.getByRole('article', { name: 'Ideas' })).toHaveAttribute(
      'data-note-color',
      'yellow',
    );
  });

  it('closes the palette with Esc or a click outside, without changing anything', async () => {
    const user = await openAt('/', [buildNote({ title: 'Ideas' })]);
    const button = screen.getByRole('button', { name: 'Colour: Ideas' });

    await user.click(button);
    expect(button).toHaveAttribute('aria-expanded', 'true');
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('radiogroup')).not.toBeInTheDocument();
    expect(button).toHaveFocus();

    await user.click(button);
    await user.click(screen.getByRole('heading', { name: 'Notes', level: 1 }));
    expect(screen.queryByRole('radiogroup')).not.toBeInTheDocument();
    expect(mockedNotes.update).not.toHaveBeenCalled();
  });

  it('is not offered in the trash', async () => {
    await openAt('/trash', [buildNote({ title: 'Old', trashedAt: '2026-12-20T10:00:00.000Z' })]);
    expect(screen.queryByRole('button', { name: 'Colour: Old' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'More actions: Old' })).not.toBeInTheDocument();
  });
});

describe('Make a copy', () => {
  afterEach(() => jest.resetAllMocks());

  it('copies from the More menu; the copy appears first', async () => {
    const note = buildNote({ title: 'Recipe' });
    const copy = buildNote({ title: 'Recipe (copy)' });
    mockedNotes.copy.mockResolvedValue(copy);
    const user = await openAt('/', [note]);

    await user.click(screen.getByRole('button', { name: 'More actions: Recipe' }));
    const menu = screen.getByRole('menu', { name: 'More actions' });
    // The first item has focus; the arrow keys move between them.
    expect(within(menu).getByRole('menuitem', { name: 'Add label' })).toHaveFocus();
    await user.keyboard('{ArrowDown}');
    expect(within(menu).getByRole('menuitem', { name: 'Remind me' })).toHaveFocus();
    await user.keyboard('{ArrowDown}');
    expect(within(menu).getByRole('menuitem', { name: 'Make a copy' })).toHaveFocus();
    await user.keyboard('{ArrowDown}');
    expect(within(menu).getByRole('menuitem', { name: 'Download as…' })).toHaveFocus();
    await user.keyboard('{ArrowDown}');
    expect(within(menu).getByRole('menuitem', { name: 'Add label' })).toHaveFocus();
    await user.keyboard('{End}');
    expect(within(menu).getByRole('menuitem', { name: 'Download as…' })).toHaveFocus();
    await user.click(within(menu).getByRole('menuitem', { name: 'Make a copy' }));

    expect(mockedNotes.copy).toHaveBeenCalledWith(note.id);
    expect(await screen.findByText('Copy made')).toBeInTheDocument();
    const titles = screen
      .getAllByRole('article')
      .map((card) => card.getAttribute('aria-labelledby'));
    expect(titles[0]).toBe(`note-${copy.id}-title`);
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();
  });

  it('from the archive, says the copy is in Notes and leaves the archive as it is', async () => {
    const note = buildNote({ title: 'Tax', isArchived: true });
    mockedNotes.copy.mockResolvedValue(buildNote({ title: 'Tax (copy)' }));
    const user = await openAt('/archive', [note]);

    await user.click(screen.getByRole('button', { name: 'More actions: Tax' }));
    await user.click(screen.getByRole('menuitem', { name: 'Make a copy' }));

    expect(await screen.findByText('Copy made in Notes')).toBeInTheDocument();
    expect(screen.getAllByRole('article')).toHaveLength(1);
  });

  it('says so when copying fails', async () => {
    mockedNotes.copy.mockRejectedValue(apiError(409, 'NOTE_IN_TRASH', 'This note is in the trash'));
    const user = await openAt('/', [buildNote({ title: 'Recipe' })]);

    await user.click(screen.getByRole('button', { name: 'More actions: Recipe' }));
    await user.click(screen.getByRole('menuitem', { name: 'Make a copy' }));

    expect(
      await screen.findByText('Could not copy the note. This note is in the trash'),
    ).toBeInTheDocument();
  });

  it('a search reloads the list instead of guessing where the copy goes', async () => {
    const note = buildNote({ title: 'Recipe' });
    mockedNotes.copy.mockResolvedValue(buildNote({ title: 'Recipe (copy)' }));
    const user = await openAt('/?q=Recipe', [note]);
    await waitFor(() => expect(mockedNotes.list).toHaveBeenCalledTimes(1));

    await user.click(screen.getByRole('button', { name: 'More actions: Recipe' }));
    await user.click(screen.getByRole('menuitem', { name: 'Make a copy' }));

    await waitFor(() => expect(mockedNotes.list).toHaveBeenCalledTimes(2));
  });
});

describe('Drag-and-drop handles', () => {
  afterEach(() => jest.resetAllMocks());

  it('are there in the manual order, and not while searching, filtering, sorting or in the trash', async () => {
    await openAt('/', [buildNote({ title: 'One' })]);
    expect(screen.getByRole('button', { name: 'Move note: One' })).toBeInTheDocument();
  });

  it.each(['/?q=One', '/?color=red', '/?sort=title', '/trash'])('none at %s', async (path) => {
    const trashedAt = path === '/trash' ? '2026-12-20T10:00:00.000Z' : null;
    await openAt(path, [buildNote({ title: 'One', trashedAt })]);
    expect(screen.queryByRole('button', { name: /^Move note/ })).not.toBeInTheDocument();
  });
});
