import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { authApi } from '../../api/auth.api';
import { notesApi } from '../../api/notes.api';
import { apiError, buildNote, demoUser, pageOf, renderAt } from '../../test-utils/renderApp';
import type { ChecklistItem, Note } from '../../types/models';
import { CARD_ITEMS } from './ChecklistPreview';

jest.mock('../../api/auth.api');
jest.mock('../../api/notes.api');
jest.mock('../editor/RichTextEditor', () =>
  jest.requireActual<typeof import('../../test-utils/mockRichTextEditor')>(
    '../../test-utils/mockRichTextEditor',
  ),
);
jest.setTimeout(15_000);

const mockedNotes = jest.mocked(notesApi);

async function openAt(path: string, notes: Note[]): Promise<ReturnType<typeof userEvent.setup>> {
  jest.mocked(authApi).me.mockResolvedValue(demoUser);
  mockedNotes.list.mockResolvedValue(pageOf(notes));
  const user = userEvent.setup();
  renderAt(path);
  if (notes[0]) await screen.findByRole('article', { name: notes[0].title });
  else await screen.findByRole('heading', { name: 'Notes', level: 1 });
  return user;
}

const items = (...list: [string, boolean?][]): ChecklistItem[] =>
  list.map(([text, isChecked = false], position) => ({
    id: `item-${position}`,
    text,
    isChecked,
    position,
  }));

const checklistNote = (overrides: Partial<Note> = {}): Note =>
  buildNote({
    title: 'Shopping',
    type: 'checklist',
    content: '',
    checklist: items(['Milk'], ['Eggs', true], ['Tea']),
    ...overrides,
  });

const editor = (): HTMLElement => screen.getByRole('dialog', { name: /note/i });

describe('Checklist notes: cards', () => {
  afterEach(() => jest.resetAllMocks());

  it('shows the unticked items, then how many more and how many are completed', async () => {
    const many = items(
      ...Array.from({ length: CARD_ITEMS + 2 }, (_, i): [string] => [`Item ${i}`]),
      ['Done', true],
    );
    await openAt('/', [checklistNote({ checklist: many })]);
    const card = screen.getByRole('article', { name: 'Shopping' });

    expect(within(card).getAllByRole('checkbox')).toHaveLength(CARD_ITEMS);
    expect(within(card).getByText('+ 2 more · 1 completed item')).toBeInTheDocument();
  });

  it('ticks an item from the card at once and saves it', async () => {
    const note = checklistNote();
    const saved = { ...note, checklist: items(['Milk', true], ['Eggs', true], ['Tea']) };
    mockedNotes.setChecklistItem.mockResolvedValue(saved);
    const user = await openAt('/', [note]);
    const card = screen.getByRole('article', { name: 'Shopping' });

    await user.click(within(card).getByRole('checkbox', { name: 'Mark done: Milk' }));

    expect(mockedNotes.setChecklistItem).toHaveBeenCalledWith(note.id, 'item-0', true);
    expect(
      within(card).queryByRole('checkbox', { name: 'Mark done: Milk' }),
    ).not.toBeInTheDocument();
    expect(within(card).getByText('2 completed items')).toBeInTheDocument();
  });

  it('puts the item back and says so when ticking fails', async () => {
    mockedNotes.setChecklistItem.mockRejectedValue(apiError(500, 'INTERNAL_ERROR', 'Server down'));
    const user = await openAt('/', [checklistNote()]);
    const card = screen.getByRole('article', { name: 'Shopping' });

    await user.click(within(card).getByRole('checkbox', { name: 'Mark done: Tea' }));

    expect(await screen.findByText(/Could not update the item/)).toBeInTheDocument();
    expect(within(card).getByRole('checkbox', { name: 'Mark done: Tea' })).not.toBeChecked();
  });

  it('opens the note from an item’s text', async () => {
    const user = await openAt('/', [checklistNote()]);
    const card = screen.getByRole('article', { name: 'Shopping' });

    await user.click(within(card).getByText('Milk'));

    expect(await screen.findByRole('dialog', { name: 'Edit note' })).toBeInTheDocument();
  });

  it('can’t tick items in the trash', async () => {
    await openAt('/trash', [checklistNote({ trashedAt: '2026-12-20T10:00:00.000Z' })]);
    const card = screen.getByRole('article', { name: 'Shopping' });
    expect(within(card).getByRole('checkbox', { name: 'Mark done: Milk' })).toBeDisabled();
  });
});

describe('Checklist notes: editor', () => {
  afterEach(() => jest.resetAllMocks());

  it('creates a checklist with "Show checkboxes"', async () => {
    mockedNotes.create.mockResolvedValue(checklistNote({ title: 'Trip' }));
    const user = await openAt('/', []);

    await user.click(screen.getByRole('link', { name: 'Take a note…' }));
    await screen.findByRole('dialog', { name: 'New note' });
    await user.type(within(editor()).getByRole('textbox', { name: 'Title' }), 'Trip');
    await user.click(within(editor()).getByRole('button', { name: 'Show checkboxes' }));

    const fresh = within(editor()).getByRole('textbox', { name: 'New list item' });
    expect(fresh).toHaveFocus();
    await user.type(fresh, 'Tickets{Enter}Passport');
    await user.click(within(editor()).getByRole('checkbox', { name: 'Mark done: Tickets' }));
    await user.click(within(editor()).getByRole('button', { name: 'Save' }));

    expect(mockedNotes.create).toHaveBeenCalledWith({
      title: 'Trip',
      type: 'checklist',
      checklist: [
        { text: 'Tickets', isChecked: true },
        { text: 'Passport', isChecked: false },
      ],
    });
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  });

  it('turns a text note’s lines into items, and saves them', async () => {
    const note = buildNote({ title: 'Plan', content: '<p>Book</p><p>Pack</p>' });
    mockedNotes.update.mockResolvedValue({ ...note, type: 'checklist' });
    const user = await openAt('/', [note]);

    await user.click(screen.getByRole('link', { name: 'Open note: Plan' }));
    await screen.findByRole('dialog', { name: 'Edit note' });
    await user.click(within(editor()).getByRole('button', { name: 'Show checkboxes' }));

    const list = within(editor()).getByRole('list', { name: 'Checklist items' });
    expect(
      within(list)
        .getAllByRole('textbox', { name: 'List item' })
        .map((input) => (input as HTMLInputElement).value),
    ).toEqual(['Book', 'Pack']);
    await user.click(within(editor()).getByRole('button', { name: 'Save' }));

    expect(mockedNotes.update).toHaveBeenCalledWith(note.id, {
      title: 'Plan',
      type: 'checklist',
      checklist: [
        { text: 'Book', isChecked: false },
        { text: 'Pack', isChecked: false },
      ],
    });
  });

  it('edits a checklist, and "Hide checkboxes" turns it back into text', async () => {
    const note = checklistNote();
    mockedNotes.update.mockResolvedValue({ ...note, type: 'text' });
    const user = await openAt('/', [note]);

    await user.click(screen.getByRole('link', { name: 'Open note: Shopping' }));
    await screen.findByRole('dialog', { name: 'Edit note' });
    expect(within(editor()).getByRole('textbox', { name: 'New list item' })).toHaveFocus();
    expect(within(editor()).getByRole('button', { name: '1 completed item' })).toBeInTheDocument();

    await user.click(within(editor()).getByRole('button', { name: 'Hide checkboxes' }));
    const text = within(editor()).getByRole('textbox', { name: 'Note' });
    expect(text).toHaveValue('<p>Milk</p><p>Eggs</p><p>Tea</p>');
    await user.click(within(editor()).getByRole('button', { name: 'Save' }));

    expect(mockedNotes.update).toHaveBeenCalledWith(note.id, {
      title: 'Shopping',
      content: '<p>Milk</p><p>Eggs</p><p>Tea</p>',
      type: 'text',
    });
  });

  it('keeps item ids when saving, and asks before discarding a tick', async () => {
    const note = checklistNote();
    mockedNotes.update.mockResolvedValue(note);
    const user = await openAt('/', [note]);

    await user.click(screen.getByRole('link', { name: 'Open note: Shopping' }));
    await screen.findByRole('dialog', { name: 'Edit note' });
    await user.click(within(editor()).getByRole('checkbox', { name: 'Mark done: Tea' }));
    await user.click(within(editor()).getByRole('button', { name: 'Cancel' }));
    expect(screen.getByRole('dialog', { name: 'Discard changes?' })).toBeVisible();
    await user.click(screen.getByRole('button', { name: 'Keep editing' }));

    await user.click(within(editor()).getByRole('button', { name: 'Save' }));
    expect(mockedNotes.update).toHaveBeenCalledWith(note.id, {
      title: 'Shopping',
      type: 'checklist',
      checklist: [
        { id: 'item-0', text: 'Milk', isChecked: false },
        { id: 'item-1', text: 'Eggs', isChecked: true },
        { id: 'item-2', text: 'Tea', isChecked: true },
      ],
    });
  });

  it('won’t save an untitled checklist with no items', async () => {
    const user = await openAt('/', []);
    await user.click(screen.getByRole('link', { name: 'Take a note…' }));
    await screen.findByRole('dialog', { name: 'New note' });
    await user.click(within(editor()).getByRole('button', { name: 'Show checkboxes' }));
    await user.click(within(editor()).getByRole('button', { name: 'Save' }));

    expect(within(editor()).getByRole('alert')).toHaveTextContent(
      'Add a title or some text first.',
    );
    expect(mockedNotes.create).not.toHaveBeenCalled();
  });
});
