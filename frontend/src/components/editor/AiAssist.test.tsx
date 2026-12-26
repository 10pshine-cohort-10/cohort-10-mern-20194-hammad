import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { aiApi } from '../../api/ai.api';
import { authApi } from '../../api/auth.api';
import { labelsApi } from '../../api/labels.api';
import { notesApi } from '../../api/notes.api';
import { apiError, buildNote, demoUser, pageOf, renderAt } from '../../test-utils/renderApp';
import type { Note } from '../../types/models';

jest.mock('../../api/ai.api');
jest.mock('../../api/auth.api');
jest.mock('../../api/labels.api');
jest.mock('../../api/notes.api');
jest.mock('./RichTextEditor', () =>
  jest.requireActual<typeof import('../../test-utils/mockRichTextEditor')>(
    '../../test-utils/mockRichTextEditor',
  ),
);
const mockedAi = jest.mocked(aiApi);
const WORK = { id: 'l1', name: 'Work' };
const HOME = { id: 'l2', name: 'Home' };

async function openNote(note: Note | null): Promise<HTMLElement> {
  jest.mocked(authApi).me.mockResolvedValue(demoUser);
  jest.mocked(labelsApi).list.mockResolvedValue([HOME, WORK]);
  jest.mocked(notesApi).list.mockResolvedValue(pageOf(note ? [note] : []));
  renderAt(note ? `/notes/${note.id}` : '/notes/new');
  return screen.findByRole('dialog', { name: note ? 'Edit note' : 'New note' });
}

async function choose(item: string): Promise<void> {
  await userEvent.click(screen.getByRole('button', { name: 'AI help' }));
  await userEvent.click(screen.getByRole('menuitem', { name: item }));
}

const click = (name: string): Promise<void> =>
  userEvent.click(screen.getByRole('button', { name }));
const text = (): HTMLElement => screen.getByRole('textbox', { name: 'Note' });

describe('AiAssist', () => {
  afterEach(() => jest.resetAllMocks());

  it('suggests a title from the unsaved text; it is used only when accepted', async () => {
    await openNote(null);
    let answer: (title: string) => void = () => undefined;
    mockedAi.title.mockReturnValue(new Promise((resolve) => (answer = resolve)));
    await userEvent.type(text(), '<p>Milk</p>');
    await choose('Suggest a title');

    expect(screen.getByText('Thinking of a title…')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'AI help' })).toBeDisabled();
    expect(mockedAi.title).toHaveBeenCalledWith('<p>Milk</p>');
    answer('Groceries');

    const panel = await screen.findByRole('region', { name: 'Suggested title' });
    expect(panel).toHaveTextContent('Groceries');
    expect(screen.getByRole('textbox', { name: 'Title' })).toHaveValue('');
    await click('Use title');
    expect(screen.getByRole('textbox', { name: 'Title' })).toHaveValue('Groceries');
    expect(panel).not.toBeInTheDocument();
  });

  it('previews corrected text, sanitized, to accept or discard', async () => {
    await openNote(buildNote({ content: '<p>It are.</p>' }));
    mockedAi.grammar.mockResolvedValue({
      content: '<p>It is.<img src="x" onerror="alert(1)"></p>',
      changed: true,
    });
    await choose('Fix spelling and grammar');
    const preview = await screen.findByRole('group', { name: 'Preview' });
    expect(preview.innerHTML).toBe('<p>It is.</p>');
    await click('Discard');
    expect(text()).toHaveValue('<p>It are.</p>');

    mockedAi.grammar.mockResolvedValue({ content: '<p>It is.</p>', changed: true });
    await choose('Fix spelling and grammar');
    await screen.findByRole('group', { name: 'Preview' });
    await click('Accept');
    expect(text()).toHaveValue('<p>It is.</p>');
    expect(jest.mocked(notesApi).update).not.toHaveBeenCalled();
  });

  it('cannot replace text that was edited after the check', async () => {
    await openNote(buildNote({ content: '<p>It are.</p>' }));
    mockedAi.grammar.mockResolvedValue({ content: '<p>It is.</p>', changed: true });
    await choose('Fix spelling and grammar');
    await screen.findByRole('group', { name: 'Preview' });
    await userEvent.type(text(), 'More');
    expect(screen.getByRole('button', { name: 'Accept' })).toBeDisabled();
    expect(screen.getByText(/You changed the note after this check/)).toBeInTheDocument();
  });

  it('says so when there is nothing to correct, or when it fails', async () => {
    await openNote(buildNote({ content: '<p>Fine.</p>' }));
    mockedAi.grammar.mockResolvedValue({ content: '<p>Fine.</p>', changed: false });
    await choose('Fix spelling and grammar');
    expect(await screen.findByText('No mistakes found')).toBeInTheDocument();

    mockedAi.title.mockRejectedValue(apiError(429, 'AI_BUSY', 'The AI is busy right now.'));
    await choose('Suggest a title');
    expect(await screen.findByText('The AI is busy right now.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'AI help' })).toBeEnabled();
  });

  it('adds suggested labels, creating the ones that are new', async () => {
    const note = buildNote({ title: 'Trip', content: '<p>x</p>', labels: [HOME] });
    const TRAVEL = { id: 'l3', name: 'Travel' };
    const editor = await openNote(note);
    mockedAi.tags.mockResolvedValue([WORK, { id: null, name: 'Travel' }]);
    jest.mocked(labelsApi).create.mockResolvedValue(TRAVEL);
    const setLabels = jest.mocked(notesApi).setLabels;

    await choose('Suggest labels');
    expect(mockedAi.tags).toHaveBeenCalledWith({
      title: 'Trip',
      content: '<p>x</p>',
      labelIds: ['l2'],
    });
    await screen.findByRole('region', { name: 'Suggested labels' });

    setLabels.mockResolvedValueOnce({ ...note, labels: [HOME, WORK] });
    await click('Add label Work');
    expect(setLabels).toHaveBeenLastCalledWith(note.id, ['l2', 'l1']);
    expect(labelsApi.create).not.toHaveBeenCalled();
    await waitFor(() => expect(within(editor).getByText('Work')).toBeInTheDocument());

    setLabels.mockResolvedValueOnce({ ...note, labels: [HOME, TRAVEL, WORK] });
    await click('Add label Travel (new)');
    expect(labelsApi.create).toHaveBeenCalledWith('Travel');
    expect(setLabels).toHaveBeenLastCalledWith(note.id, ['l2', 'l1', 'l3']);
    // Nothing left to add.
    await waitFor(() =>
      expect(screen.queryByRole('region', { name: 'Suggested labels' })).not.toBeInTheDocument(),
    );
  });

  it('keeps a label that could not be created, and says when there are none', async () => {
    await openNote(buildNote({ content: '<p>x</p>' }));
    mockedAi.tags.mockResolvedValueOnce([{ id: null, name: 'Travel' }]);
    jest
      .mocked(labelsApi)
      .create.mockRejectedValue(apiError(409, 'LABEL_LIMIT_REACHED', 'Too many labels'));
    await choose('Suggest labels');
    await userEvent.click(await screen.findByRole('button', { name: 'Add label Travel (new)' }));
    expect(await screen.findByText(/Too many labels/)).toBeInTheDocument();
    await click('Close');

    mockedAi.tags.mockResolvedValueOnce([]);
    await choose('Suggest labels');
    expect(await screen.findByText('No labels to suggest for this note')).toBeInTheDocument();
  });

  it('offers only what fits: no labels for a new note, no grammar for a checklist', async () => {
    await openNote(null);
    await userEvent.click(screen.getByRole('button', { name: 'Show checkboxes' }));
    await userEvent.click(screen.getByRole('button', { name: 'AI help' }));
    expect(screen.getAllByRole('menuitem').map((item) => item.textContent)).toEqual([
      'Suggest a title',
    ]);
    expect(screen.getByText(/Sends this note to Groq/)).toBeInTheDocument();
  });
});
