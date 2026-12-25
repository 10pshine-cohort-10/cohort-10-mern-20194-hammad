import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { authApi } from '../../api/auth.api';
import { notesApi } from '../../api/notes.api';
import { lastSocket } from '../../test-utils/fakeSocket';
import { apiError, buildNote, demoUser, pageOf, renderAt } from '../../test-utils/renderApp';
import type { Note } from '../../types/models';

jest.mock('../../api/auth.api');
jest.mock('../../api/notes.api');
jest.mock('../editor/RichTextEditor', () =>
  jest.requireActual<typeof import('../../test-utils/mockRichTextEditor')>(
    '../../test-utils/mockRichTextEditor',
  ),
);
jest.setTimeout(15_000);

const mockedNotes = jest.mocked(notesApi);
/** Tuesday morning, local time. */
const NOW = new Date(2027, 0, 5, 10);
const iso = (day: number, hour: number): string => new Date(2027, 0, day, hour).toISOString();
const CHECKED_AT = '2027-01-05T05:00:00.000Z';

type User = ReturnType<typeof userEvent.setup>;

async function openAt(path: string, notes: Note[]): Promise<User> {
  jest.mocked(authApi).me.mockResolvedValue(demoUser);
  mockedNotes.list.mockResolvedValue(pageOf(notes));
  const user = userEvent.setup({ advanceTimers: jest.advanceTimersByTime });
  renderAt(path);
  if (notes[0]) await screen.findByRole('article', { name: notes[0].title });
  else await screen.findByText('No reminders');
  return user;
}

async function openPicker(user: User, title: string, item = 'Remind me'): Promise<HTMLElement> {
  await user.click(screen.getByRole('button', { name: `More actions: ${title}` }));
  await user.click(screen.getByRole('menuitem', { name: item }));
  return screen.getByRole('dialog', { name: `Reminder for ${title}` });
}

const card = (title: string): HTMLElement => screen.getByRole('article', { name: title });
const cardTitles = (): (string | null)[] =>
  screen.getAllByRole('article').map((article) => within(article).getByRole('heading').textContent);

beforeEach(() => {
  sessionStorage.clear();
  jest.useFakeTimers({ now: NOW });
  mockedNotes.dueReminders.mockResolvedValue({ notes: [], checkedAt: CHECKED_AT });
});

afterEach(() => {
  jest.useRealTimers();
  jest.resetAllMocks();
});

describe('Setting a reminder', () => {
  it('sets a preset from the card menu; the chip shows it', async () => {
    const note = buildNote({ title: 'Dentist' });
    mockedNotes.setReminder.mockResolvedValue({ ...note, reminderAt: iso(6, 8) });
    const user = await openAt('/', [note]);

    const picker = await openPicker(user, 'Dentist');
    expect(within(picker).queryByRole('button', { name: 'Remove reminder' })).toBeNull();
    await user.click(within(picker).getByRole('button', { name: /^Tomorrow/ }));

    expect(mockedNotes.setReminder).toHaveBeenCalledWith(note.id, iso(6, 8));
    expect(within(card('Dentist')).getByText(/^Tomorrow, 8:00/)).toBeInTheDocument();
    expect(await screen.findByText(/^Reminder set: Tomorrow/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'More actions: Dentist' })).toHaveFocus();
  });

  it('takes a custom time, but not one in the past or an empty one', async () => {
    const note = buildNote({ title: 'Dentist' });
    mockedNotes.setReminder.mockResolvedValue({ ...note, reminderAt: iso(20, 15) });
    const user = await openAt('/', [note]);
    const picker = await openPicker(user, 'Dentist');
    const field = within(picker).getByLabelText('Pick date and time');
    const submit = within(picker).getByRole('button', { name: 'Set reminder' });
    expect(field).toHaveValue('2027-01-06T08:00');

    fireEvent.change(field, { target: { value: '2027-01-05T09:00' } });
    await user.click(submit);
    expect(within(picker).getByRole('alert')).toHaveTextContent('Choose a time in the future.');
    fireEvent.change(field, { target: { value: '' } });
    await user.click(submit);
    expect(within(picker).getByRole('alert')).toHaveTextContent('Choose a date and a time.');
    expect(mockedNotes.setReminder).not.toHaveBeenCalled();

    fireEvent.change(field, { target: { value: '2027-01-20T15:00' } });
    await user.click(submit);
    expect(mockedNotes.setReminder).toHaveBeenCalledWith(note.id, iso(20, 15));
  });

  it('puts the old reminder back when saving fails', async () => {
    mockedNotes.setReminder.mockRejectedValue(apiError(500, 'INTERNAL_ERROR', 'Boom'));
    const user = await openAt('/', [buildNote({ title: 'Dentist', reminderAt: iso(5, 18) })]);
    const picker = await openPicker(user, 'Dentist', 'Change reminder');
    await user.click(within(picker).getByRole('button', { name: /^Next week/ }));

    expect(await screen.findByText('Could not set the reminder. Boom')).toBeInTheDocument();
    expect(within(card('Dentist')).getByText(/^Today, 6:00/)).toBeInTheDocument();
  });

  it('removes it from the editor and keeps focus in the dialog', async () => {
    const note = buildNote({ title: 'Dentist', reminderAt: iso(6, 8) });
    mockedNotes.clearReminder.mockResolvedValue({ ...note, reminderAt: null });
    const user = await openAt('/', [note]);
    await user.click(screen.getByRole('link', { name: 'Open note: Dentist' }));
    const editor = await screen.findByRole('dialog', { name: 'Edit note' });

    await user.click(within(editor).getByRole('button', { name: 'Remove reminder' }));

    expect(mockedNotes.clearReminder).toHaveBeenCalledWith(note.id);
    expect(within(editor).queryByText(/^Tomorrow/)).not.toBeInTheDocument();
    expect(editor).toHaveFocus();
  });

  it('marks a reminder as overdue once its time passes', async () => {
    await openAt('/', [buildNote({ title: 'Dentist', reminderAt: iso(5, 11) })]);
    expect(within(card('Dentist')).getByText('Reminder:')).toBeInTheDocument();
    await act(() => jest.advanceTimersByTimeAsync(61 * 60_000));
    expect(within(card('Dentist')).getByText('Overdue reminder:')).toBeInTheDocument();
  });
});

describe('Reminders page', () => {
  it('asks for the reminders view and explains an empty one', async () => {
    await openAt('/reminders', []);
    expect(screen.getByRole('heading', { name: 'Reminders', level: 1 })).toBeInTheDocument();
    expect(mockedNotes.list).toHaveBeenCalledWith(1, { view: 'reminders' });
  });

  it('moves a changed note to its place, and drops one without a reminder', async () => {
    const first = buildNote({ title: 'First', reminderAt: iso(5, 12) });
    const second = buildNote({ title: 'Second', reminderAt: iso(7, 12) });
    mockedNotes.setReminder.mockResolvedValue({ ...first, reminderAt: iso(11, 8) });
    mockedNotes.clearReminder.mockResolvedValue({ ...first, reminderAt: null });
    const user = await openAt('/reminders', [first, second]);

    let picker = await openPicker(user, 'First', 'Change reminder');
    await user.click(within(picker).getByRole('button', { name: /^Next week/ }));
    await waitFor(() => expect(cardTitles()).toEqual(['Second', 'First']));

    picker = await openPicker(user, 'First', 'Change reminder');
    await user.click(within(picker).getByRole('button', { name: 'Remove reminder' }));
    expect(cardTitles()).toEqual(['Second']);
    expect(await screen.findByText('Reminder removed')).toBeInTheDocument();
  });

  it('puts a note back when removing its reminder fails', async () => {
    mockedNotes.clearReminder.mockRejectedValue(apiError(500, 'INTERNAL_ERROR', 'Boom'));
    const user = await openAt('/reminders', [
      buildNote({ title: 'First', reminderAt: iso(5, 12) }),
      buildNote({ title: 'Second', reminderAt: iso(7, 12) }),
    ]);
    const picker = await openPicker(user, 'First', 'Change reminder');
    await user.click(within(picker).getByRole('button', { name: 'Remove reminder' }));
    expect(await screen.findByText('Could not remove the reminder. Boom')).toBeInTheDocument();
    expect(cardTitles()).toEqual(['First', 'Second']);
  });

  it('keeps a note that is archived there', async () => {
    const note = buildNote({ title: 'First', reminderAt: iso(5, 12) });
    mockedNotes.archive.mockResolvedValue({ ...note, isArchived: true });
    const user = await openAt('/reminders', [note]);
    await user.click(screen.getByRole('button', { name: 'Archive: First' }));
    expect(await screen.findByRole('button', { name: 'Unarchive: First' })).toBeInTheDocument();
    expect(await screen.findByText('Note archived')).toBeInTheDocument();
  });
});

describe('Due reminders', () => {
  /** The server says that a reminder fell due. */
  const announce = (noteId = 'n'): Promise<void> =>
    act(async () => {
      lastSocket().receive('reminder:due', { noteId }, null);
      await jest.advanceTimersByTimeAsync(0);
    });

  it('asks what is due when the server announces it, and opens the note from the toast', async () => {
    const note = buildNote({ title: 'Dentist', reminderAt: iso(5, 10) });
    const user = await openAt('/', [note]);
    expect(mockedNotes.dueReminders).toHaveBeenCalledTimes(1);
    expect(mockedNotes.dueReminders).toHaveBeenLastCalledWith(undefined);

    mockedNotes.dueReminders.mockResolvedValueOnce({ notes: [note], checkedAt: 'next' });
    await announce();
    expect(mockedNotes.dueReminders).toHaveBeenLastCalledWith(CHECKED_AT);
    expect(screen.getByText('Reminder: Dentist')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Open' }));
    expect(await screen.findByRole('dialog', { name: 'Edit note' })).toBeInTheDocument();
    await announce();
    expect(mockedNotes.dueReminders).toHaveBeenLastCalledWith('next');
  });

  it('does not poll, but asks again on reconnecting', async () => {
    await openAt('/', [buildNote({ title: 'One' })]);
    await act(() => jest.advanceTimersByTimeAsync(10 * 60_000));
    expect(mockedNotes.dueReminders).toHaveBeenCalledTimes(1);
    await act(async () => {
      lastSocket().happen('connect');
      await jest.advanceTimersByTimeAsync(0);
    });
    expect(mockedNotes.dueReminders).toHaveBeenCalledTimes(2);
  });

  it('asks once more when a reminder is announced during a check', async () => {
    await openAt('/', [buildNote({ title: 'One' })]);
    let answer: (due: { notes: Note[]; checkedAt: string }) => void = () => undefined;
    mockedNotes.dueReminders.mockReturnValueOnce(new Promise((resolve) => (answer = resolve)));
    await announce('a');
    await announce('b');
    expect(mockedNotes.dueReminders).toHaveBeenCalledTimes(2);

    mockedNotes.dueReminders.mockResolvedValueOnce({
      notes: [buildNote({ title: 'Late' })],
      checkedAt: 'later',
    });
    await act(async () => {
      answer({ notes: [], checkedAt: 'middle' });
      await jest.advanceTimersByTimeAsync(0);
    });
    expect(mockedNotes.dueReminders).toHaveBeenLastCalledWith('middle');
    expect(screen.getByText('Reminder: Late')).toBeInTheDocument();
  });

  it('does not leave an open editor', async () => {
    const other = buildNote({ title: 'Other' });
    const due = buildNote({ title: 'Dentist' });
    const user = await openAt('/', [other, due]);
    await user.click(screen.getByRole('link', { name: 'Open note: Other' }));
    const editor = await screen.findByRole('dialog', { name: 'Edit note' });

    mockedNotes.dueReminders.mockResolvedValueOnce({ notes: [due], checkedAt: 'next' });
    await announce();
    await user.click(screen.getByRole('button', { name: 'Open' }));

    expect(screen.getByText('Close the note you have open first.')).toBeInTheDocument();
    expect(within(editor).getByRole('textbox', { name: 'Title' })).toHaveValue('Other');
  });

  it('sums up many, and tries again from the same time after a failure', async () => {
    const user = await openAt('/', [buildNote({ title: 'One' })]);
    mockedNotes.dueReminders.mockRejectedValueOnce(apiError(0, 'NETWORK_ERROR', 'Offline'));
    await announce();
    expect(screen.queryByText(/Offline/)).not.toBeInTheDocument();

    mockedNotes.dueReminders.mockResolvedValueOnce({
      notes: [1, 2, 3, 4].map(() => buildNote()),
      checkedAt: 'next',
    });
    await announce();
    expect(mockedNotes.dueReminders).toHaveBeenLastCalledWith(CHECKED_AT);
    expect(screen.getByText('4 reminders are due')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'View' }));
    expect(await screen.findByRole('heading', { name: 'Reminders' })).toBeInTheDocument();
  });
});
