import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { aiApi, type AssistantAnswer } from '../api/ai.api';
import { authApi } from '../api/auth.api';
import { labelsApi } from '../api/labels.api';
import { notesApi } from '../api/notes.api';
import { apiError, buildNote, demoUser, pageOf, renderAt } from '../test-utils/renderApp';

jest.mock('../api/ai.api');
jest.mock('../api/auth.api');
jest.mock('../api/labels.api');
jest.mock('../api/notes.api');
jest.mock('../components/editor/RichTextEditor', () =>
  jest.requireActual<typeof import('../test-utils/mockRichTextEditor')>(
    '../test-utils/mockRichTextEditor',
  ),
);
const ask = jest.mocked(aiApi).assistant;
const listNotes = jest.mocked(notesApi).list;
const trip = buildNote({ title: 'Trip' });

async function openPage(): Promise<HTMLElement> {
  jest.mocked(authApi).me.mockResolvedValue(demoUser);
  jest.mocked(labelsApi).list.mockResolvedValue([]);
  listNotes.mockResolvedValue(pageOf([trip]));
  renderAt('/assistant');
  await screen.findByRole('heading', { name: 'Assistant', level: 1 });
  await waitFor(() => expect(listNotes).toHaveBeenCalledTimes(1));
  return screen.getByRole('log', { name: 'Conversation' });
}
const input = (): HTMLElement => screen.getByRole('textbox', { name: 'Message to the assistant' });

describe('AssistantPage', () => {
  beforeAll(() => {
    // jsdom has no layout.
    Element.prototype.scrollIntoView = jest.fn();
  });
  afterEach(() => jest.resetAllMocks());

  it('is in the sidebar, and answers a suggested question', async () => {
    const log = await openPage();
    expect(screen.getByRole('link', { name: 'Assistant' })).toHaveAttribute('href', '/assistant');
    let answer: (value: AssistantAnswer) => void = () => undefined;
    ask.mockReturnValue(new Promise((resolve) => (answer = resolve)));

    await userEvent.click(screen.getByRole('button', { name: 'How many notes do I have?' }));
    expect(within(log).getByText('Working on it…')).toBeInTheDocument();
    expect(ask).toHaveBeenCalledWith(
      [{ role: 'user', content: 'How many notes do I have?' }],
      expect.any(String),
    );
    // Writing goes on; sending has to wait.
    await userEvent.type(input(), 'Next{Enter}');
    expect(ask).toHaveBeenCalledTimes(1);

    answer({ reply: 'You have <b>1</b> note.', actions: [] });
    // Plain text, never HTML.
    expect(await within(log).findByText('You have <b>1</b> note.')).toBeInTheDocument();
    expect(screen.queryByRole('list', { name: 'Examples' })).not.toBeInTheDocument();
    // Nothing changed, so nothing is loaded again.
    expect(listNotes).toHaveBeenCalledTimes(1);
  });

  it('shows what was changed, reloads the notes and opens one over the chat', async () => {
    const log = await openPage();
    ask.mockResolvedValue({
      reply: 'Done.',
      actions: [
        { tool: 'archive_note', noteId: trip.id, summary: 'Archived "Trip"' },
        { tool: 'trash_note', noteId: 'n2', summary: 'Moved "Old" to the trash' },
      ],
    });
    await userEvent.type(input(), 'Archive it{Enter}');
    expect(input()).toHaveValue('');
    const changes = await within(log).findByRole('list', { name: 'Changes made' });
    expect(within(changes).getByRole('link', { name: 'Moved "Old" to the trash' })).toHaveAttribute(
      'href',
      '/trash',
    );
    await waitFor(() => expect(listNotes).toHaveBeenCalledTimes(2));
    expect(labelsApi.list).toHaveBeenCalledTimes(2);

    await userEvent.click(within(changes).getByRole('link', { name: 'Archived "Trip"' }));
    const editor = await screen.findByRole('dialog', { name: 'Edit note' });
    await userEvent.click(within(editor).getByRole('button', { name: 'Cancel' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(within(log).getByText('Done.')).toBeInTheDocument();
  });

  it('sends the last ten messages; New chat starts over', async () => {
    await openPage();
    ask.mockResolvedValue({ reply: 'ok', actions: [] });
    for (let i = 1; i <= 6; i++) {
      await userEvent.type(input(), `q${i}{Enter}`);
      await waitFor(() => expect(screen.getAllByText('ok')).toHaveLength(i));
    }
    const messages = ask.mock.lastCall?.[0] ?? [];
    expect(messages).toHaveLength(10);
    expect(messages.at(-1)).toEqual({ role: 'user', content: 'q6' });

    await userEvent.click(screen.getByRole('button', { name: 'New chat' }));
    expect(screen.queryByText('ok')).not.toBeInTheDocument();
    expect(screen.getByRole('list', { name: 'Examples' })).toBeInTheDocument();
  });

  it('after an error, asks again with the same message', async () => {
    const log = await openPage();
    ask.mockRejectedValueOnce(apiError(429, 'AI_BUSY', 'The AI is busy right now.'));
    await userEvent.type(input(), 'Hi{Shift>}{Enter}{/Shift}there');
    await userEvent.click(screen.getByRole('button', { name: 'Send' }));
    expect(await within(log).findByRole('alert')).toHaveTextContent('The AI is busy right now.');
    // It may have changed something before it failed.
    await waitFor(() => expect(listNotes).toHaveBeenCalledTimes(2));

    ask.mockResolvedValue({ reply: 'Hello!', actions: [] });
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await within(log).findByText('Hello!')).toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(ask.mock.lastCall?.[0]).toEqual([{ role: 'user', content: 'Hi\nthere' }]);
  });
});
