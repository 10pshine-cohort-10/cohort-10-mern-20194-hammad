import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { authApi } from '../../api/auth.api';
import { labelsApi } from '../../api/labels.api';
import { notesApi } from '../../api/notes.api';
import { usersApi } from '../../api/users.api';
import { apiError, buildStats, demoUser, pageOf, renderAt } from '../../test-utils/renderApp';
import { MAX_IMPORT_BYTES, saveFile } from '../../utils/download';

jest.mock('../../api/auth.api');
jest.mock('../../api/notes.api');
jest.mock('../../api/users.api');
jest.mock('../../utils/download', () => ({
  ...jest.requireActual<typeof import('../../utils/download')>('../../utils/download'),
  saveFile: jest.fn(),
}));
const mockedNotes = jest.mocked(notesApi);
const mockedUsers = jest.mocked(usersApi);

const jsonFile = (content = '{}'): File =>
  new File([content], 'notes.json', { type: 'application/json' });

async function openSection(): Promise<{
  user: ReturnType<typeof userEvent.setup>;
  section: HTMLElement;
}> {
  jest.mocked(authApi).me.mockResolvedValue(demoUser);
  mockedNotes.list.mockResolvedValue(pageOf([]));
  mockedUsers.stats.mockResolvedValue(buildStats({ total: 2 }));
  const user = userEvent.setup();
  renderAt('/profile');
  const section = await screen.findByRole('region', { name: 'Export and import' });
  await screen.findByText('2');
  return { user, section };
}

describe('DataSection', () => {
  afterEach(() => jest.resetAllMocks());

  it('exports all notes to a file', async () => {
    const file = { filename: 'inkwell-notes.json', text: '{}' };
    mockedNotes.exportAll.mockResolvedValue(file);
    const { user } = await openSection();

    await user.click(screen.getByRole('button', { name: 'Export all notes' }));

    expect(jest.mocked(saveFile)).toHaveBeenCalledWith(file);
  });

  it('says when the export fails', async () => {
    mockedNotes.exportAll.mockRejectedValue(apiError(0, 'NETWORK_ERROR', 'Offline'));
    const { user } = await openSection();

    await user.click(screen.getByRole('button', { name: 'Export all notes' }));

    expect(await screen.findByText('Could not export your notes. Offline')).toBeInTheDocument();
    expect(jest.mocked(saveFile)).not.toHaveBeenCalled();
  });

  it('the import button opens the file chooser', async () => {
    const { user } = await openSection();
    const click = jest.spyOn(screen.getByTestId('import-file'), 'click');
    await user.click(screen.getByRole('button', { name: 'Import notes' }));
    expect(click).toHaveBeenCalled();
  });

  it('imports a file, sums up the result and refreshes notes, labels and counts', async () => {
    mockedNotes.importNotes.mockResolvedValue({
      imported: 3,
      skipped: 1,
      errors: [
        { note: 2, message: 'The note is empty' },
        { note: null, message: 'Some labels were left out: you can have at most 100' },
      ],
    });
    const { user, section } = await openSection();
    mockedUsers.stats.mockResolvedValue(buildStats({ total: 5 }));
    const lists = mockedNotes.list.mock.calls.length;
    const labelLists = jest.mocked(labelsApi).list.mock.calls.length;
    const file = jsonFile();

    await user.upload(screen.getByTestId('import-file'), file);

    const summary = await within(section).findByText('3 notes imported, 1 note skipped.');
    expect(summary).toBeInTheDocument();
    expect(within(section).getByText('Note 2: The note is empty')).toBeInTheDocument();
    expect(within(section).getByText(/^Some labels were left out/)).toBeInTheDocument();
    expect(mockedNotes.importNotes).toHaveBeenCalledWith(file);
    expect(await screen.findByText('5')).toBeInTheDocument();
    await waitFor(() => expect(mockedNotes.list.mock.calls.length).toBeGreaterThan(lists));
    expect(jest.mocked(labelsApi).list.mock.calls.length).toBeGreaterThan(labelLists);
  });

  it('lists the first ten problems, and refreshes nothing when nothing was added', async () => {
    mockedNotes.importNotes.mockResolvedValue({
      imported: 0,
      skipped: 12,
      errors: Array.from({ length: 12 }, (_, i) => ({ note: i + 1, message: 'Empty' })),
    });
    const { user, section } = await openSection();
    const lists = mockedNotes.list.mock.calls.length;

    await user.upload(screen.getByTestId('import-file'), jsonFile());

    expect(await within(section).findByText('and 2 more')).toBeInTheDocument();
    expect(within(section).getAllByRole('listitem')).toHaveLength(11);
    expect(mockedNotes.list).toHaveBeenCalledTimes(lists);
  });

  it('says when the file has no notes, is refused, or is too large to send', async () => {
    mockedNotes.importNotes.mockResolvedValueOnce({ imported: 0, skipped: 0, errors: [] });
    const { user, section } = await openSection();
    const input = screen.getByTestId('import-file');

    await user.upload(input, jsonFile());
    expect(await within(section).findByText('The file has no notes.')).toBeInTheDocument();

    mockedNotes.importNotes.mockRejectedValueOnce(
      apiError(400, 'INVALID_IMPORT_FILE', 'This file is not an Inkwell export'),
    );
    await user.upload(input, jsonFile('oops'));
    expect(await within(section).findByRole('alert')).toHaveTextContent('not an Inkwell export');
    expect(within(section).queryByText('The file has no notes.')).not.toBeInTheDocument();

    await user.upload(input, jsonFile('x'.repeat(MAX_IMPORT_BYTES + 1)));
    expect(await within(section).findByRole('alert')).toHaveTextContent('larger than 2 MB');
    expect(mockedNotes.importNotes).toHaveBeenCalledTimes(2);
  });
});
