import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { authApi } from '../../api/auth.api';
import { labelsApi } from '../../api/labels.api';
import { notesApi } from '../../api/notes.api';
import { apiError, buildNote, demoUser, pageOf, renderAt } from '../../test-utils/renderApp';
import type { Label, Note } from '../../types/models';

jest.mock('../../api/auth.api');
jest.mock('../../api/notes.api');

const mockedNotes = jest.mocked(notesApi);
const mockedLabels = jest.mocked(labelsApi);

const work: Label = { id: 'l-work', name: 'Work' };
const home: Label = { id: 'l-home', name: 'Home' };

async function openAt(
  path: string,
  notes: Note[],
  labels: Label[] = [home, work],
): Promise<ReturnType<typeof userEvent.setup>> {
  jest.mocked(authApi).me.mockResolvedValue(demoUser);
  mockedNotes.list.mockResolvedValue(pageOf(notes));
  mockedLabels.list.mockResolvedValue(labels);
  const user = userEvent.setup();
  renderAt(path);
  if (notes[0]) await screen.findByRole('article', { name: notes[0].title });
  return user;
}

// These tests type a lot; slow machines (and coverage runs) need more than the default 5 s.
jest.setTimeout(15_000);

const sidebar = (): HTMLElement => screen.getByRole('navigation', { name: 'Main' });

describe('Labels', () => {
  afterEach(() => jest.resetAllMocks());

  it('lists the labels in the sidebar, linking to their pages', async () => {
    await openAt('/', [buildNote({ title: 'Plan' })]);

    const link = await within(sidebar()).findByRole('link', { name: 'Work' });
    expect(link).toHaveAttribute('href', '/labels/l-work');
    const names = within(sidebar())
      .getAllByRole('link')
      .map((item) => item.textContent);
    expect(names).toEqual(['Notes', 'Reminders', 'Assistant', 'Home', 'Work', 'Archive', 'Trash']);
  });

  it('shows a note’s labels as chips that open the label’s page', async () => {
    const note = buildNote({ title: 'Plan', labels: [work] });
    await openAt('/', [note]);

    const card = screen.getByRole('article', { name: 'Plan' });
    const chip = within(within(card).getByRole('list', { name: 'Labels' })).getByRole('link', {
      name: 'Work',
    });
    expect(chip).toHaveAttribute('href', '/labels/l-work');
  });

  it('adds a label from the More menu; the card shows it at once', async () => {
    const note = buildNote({ title: 'Plan' });
    mockedNotes.setLabels.mockResolvedValue({ ...note, labels: [work] });
    const user = await openAt('/', [note]);
    await within(sidebar()).findByRole('link', { name: 'Work' });

    await user.click(screen.getByRole('button', { name: 'More actions: Plan' }));
    await user.click(screen.getByRole('menuitem', { name: 'Add label' }));
    const picker = screen.getByRole('dialog', { name: 'Labels for Plan' });
    expect(within(picker).getByRole('textbox', { name: 'Search or create a label' })).toHaveFocus();

    await user.click(within(picker).getByRole('checkbox', { name: 'Work' }));

    expect(mockedNotes.setLabels).toHaveBeenCalledWith(note.id, ['l-work']);
    const card = screen.getByRole('article', { name: 'Plan' });
    expect(within(card).getByRole('link', { name: 'Work' })).toBeInTheDocument();
    expect(within(picker).getByRole('checkbox', { name: 'Work' })).toBeChecked();

    // Esc closes it and gives focus back to the More button.
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('dialog', { name: 'Labels for Plan' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'More actions: Plan' })).toHaveFocus();
  });

  it('searches the labels and creates a missing one, which the note gets', async () => {
    const note = buildNote({ title: 'Plan', labels: [work] });
    const ideas = { id: 'l-ideas', name: 'Ideas' };
    mockedLabels.create.mockResolvedValue(ideas);
    mockedNotes.setLabels.mockResolvedValue({ ...note, labels: [ideas, work] });
    const user = await openAt('/', [note]);
    await within(sidebar()).findByRole('link', { name: 'Work' });

    await user.click(screen.getByRole('button', { name: 'More actions: Plan' }));
    await user.click(screen.getByRole('menuitem', { name: 'Change labels' }));
    const picker = screen.getByRole('dialog', { name: 'Labels for Plan' });
    const search = within(picker).getByRole('textbox', { name: 'Search or create a label' });

    await user.type(search, 'wo');
    expect(
      within(picker)
        .getAllByRole('checkbox')
        .map((box) => box.closest('label')?.textContent),
    ).toEqual(['Work']);
    // An existing name (in any case) can't be created again.
    await user.clear(search);
    await user.type(search, 'HOME');
    expect(within(picker).queryByRole('button', { name: /Create/ })).not.toBeInTheDocument();

    await user.clear(search);
    await user.type(search, 'Ideas{Enter}');

    expect(mockedLabels.create).toHaveBeenCalledWith('Ideas');
    await waitFor(() =>
      expect(mockedNotes.setLabels).toHaveBeenCalledWith(note.id, ['l-work', 'l-ideas']),
    );
    expect(await within(sidebar()).findByRole('link', { name: 'Ideas' })).toBeInTheDocument();
    expect(search).toHaveValue('');
  });

  it('puts the labels back and says so if the server refuses', async () => {
    const note = buildNote({ title: 'Plan', labels: [work] });
    mockedNotes.setLabels.mockRejectedValue(apiError(500, 'INTERNAL_ERROR', 'Boom'));
    const user = await openAt('/', [note]);
    await within(sidebar()).findByRole('link', { name: 'Work' });

    await user.click(screen.getByRole('button', { name: 'More actions: Plan' }));
    await user.click(screen.getByRole('menuitem', { name: 'Change labels' }));
    await user.click(screen.getByRole('checkbox', { name: 'Work' }));

    expect(await screen.findByText('Could not change the labels. Boom')).toBeInTheDocument();
    const card = screen.getByRole('article', { name: 'Plan' });
    expect(within(card).getByRole('link', { name: 'Work' })).toBeInTheDocument();
    expect(screen.getByRole('checkbox', { name: 'Work' })).toBeChecked();
  });

  it('a label’s page lists its notes; a note created there gets the label', async () => {
    const note = buildNote({ title: 'Plan', labels: [work] });
    mockedNotes.create.mockResolvedValue(buildNote({ title: 'New', labels: [work] }));
    const user = await openAt('/labels/l-work', [note]);

    expect(await screen.findByRole('heading', { level: 1, name: 'Work' })).toBeInTheDocument();
    expect(mockedNotes.list).toHaveBeenCalledWith(1, { label: 'l-work' });
    expect(within(sidebar()).getByRole('link', { name: 'Work' })).toHaveAttribute(
      'aria-current',
      'page',
    );
    // No drag handles: a label's page shows only some notes.
    expect(screen.queryByRole('button', { name: /Move note/ })).not.toBeInTheDocument();

    await user.click(screen.getByRole('link', { name: 'Take a note…' }));
    const editor = await screen.findByRole('dialog', { name: 'New note' });
    await user.type(within(editor).getByRole('textbox', { name: 'Title' }), 'New');
    await user.click(within(editor).getByRole('button', { name: 'Save' }));

    await waitFor(() =>
      expect(mockedNotes.create).toHaveBeenCalledWith(
        expect.objectContaining({ title: 'New', labelIds: ['l-work'] }),
      ),
    );
  });

  it('on a label’s page, a note that loses the label leaves the list', async () => {
    const note = buildNote({ title: 'Plan', labels: [work] });
    mockedNotes.setLabels.mockResolvedValue({ ...note, labels: [] });
    const user = await openAt('/labels/l-work', [note]);

    await user.click(screen.getByRole('button', { name: 'More actions: Plan' }));
    await user.click(screen.getByRole('menuitem', { name: 'Change labels' }));
    await user.click(screen.getByRole('checkbox', { name: 'Work' }));

    expect(mockedNotes.setLabels).toHaveBeenCalledWith(note.id, []);
    expect(screen.queryByRole('article', { name: 'Plan' })).not.toBeInTheDocument();
    expect(await screen.findByText('No notes with this label yet')).toBeInTheDocument();
  });

  it('keeps the editor open when the note loses the label of the page it is open on', async () => {
    const note = buildNote({ title: 'Plan', labels: [work] });
    mockedNotes.setLabels.mockResolvedValue({ ...note, labels: [] });
    const user = await openAt('/labels/l-work', [note]);

    await user.click(screen.getByRole('link', { name: 'Open note: Plan' }));
    const editor = await screen.findByRole('dialog', { name: 'Edit note' });
    await user.type(within(editor).getByRole('textbox', { name: 'Title' }), ' draft');
    await user.click(within(editor).getByRole('button', { name: 'Remove label: Work' }));

    // The card leaves the page, but the editor and the unsaved title stay.
    await waitFor(() =>
      expect(screen.queryByRole('article', { name: 'Plan' })).not.toBeInTheDocument(),
    );
    const still = screen.getByRole('dialog', { name: 'Edit note' });
    expect(within(still).getByRole('textbox', { name: 'Title' })).toHaveValue('Plan draft');
    expect(within(still).queryByRole('list', { name: 'Labels' })).not.toBeInTheDocument();
    expect(mockedNotes.get).not.toHaveBeenCalled();
    // The last chip is gone: focus is on the dialog, so Esc still works there.
    expect(still).toHaveFocus();
  });

  it('says so when a label’s page has no such label', async () => {
    await openAt('/labels/gone', []);
    expect(await screen.findByRole('heading', { name: 'Label not found' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Back to your notes' })).toHaveAttribute('href', '/');
  });

  it('removes a label from the editor', async () => {
    const note = buildNote({ title: 'Plan', labels: [home, work] });
    mockedNotes.setLabels.mockResolvedValue({ ...note, labels: [work] });
    const user = await openAt('/', [note]);

    await user.click(screen.getByRole('link', { name: 'Open note: Plan' }));
    const editor = await screen.findByRole('dialog', { name: 'Edit note' });
    await user.click(within(editor).getByRole('button', { name: 'Remove label: Home' }));

    expect(mockedNotes.setLabels).toHaveBeenCalledWith(note.id, ['l-work']);
    // Focus moves to the next chip's button, not to the page behind.
    expect(within(editor).getByRole('button', { name: 'Remove label: Work' })).toHaveFocus();
    await waitFor(() =>
      expect(
        within(editor).queryByRole('button', { name: 'Remove label: Home' }),
      ).not.toBeInTheDocument(),
    );
    expect(within(editor).getByRole('button', { name: 'Remove label: Work' })).toBeInTheDocument();
  });
});
