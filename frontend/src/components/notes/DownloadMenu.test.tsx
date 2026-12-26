import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { authApi } from '../../api/auth.api';
import { notesApi } from '../../api/notes.api';
import { apiError, buildNote, demoUser, pageOf, renderAt } from '../../test-utils/renderApp';
import { saveFile } from '../../utils/download';

jest.mock('../../api/auth.api');
jest.mock('../../api/notes.api');
jest.mock('../../utils/download');
const mockedNotes = jest.mocked(notesApi);

async function openDownloadMenu(): Promise<ReturnType<typeof userEvent.setup>> {
  jest.mocked(authApi).me.mockResolvedValue(demoUser);
  mockedNotes.list.mockResolvedValue(pageOf([buildNote({ id: 'n1', title: 'Plan' })]));
  const user = userEvent.setup();
  renderAt('/');
  await user.click(await screen.findByRole('button', { name: 'More actions: Plan' }));
  await user.click(screen.getByRole('menuitem', { name: 'Download as…' }));
  return user;
}

describe('DownloadMenu', () => {
  afterEach(() => jest.resetAllMocks());

  it('offers three formats and saves the chosen one', async () => {
    const file = { filename: 'plan.md', text: '# Plan' };
    mockedNotes.exportNote.mockResolvedValue(file);
    const user = await openDownloadMenu();

    expect(screen.getByRole('menu', { name: 'Download as' })).toBeInTheDocument();
    expect(screen.getAllByRole('menuitem').map((item) => item.textContent)).toEqual([
      'Plain text (.txt)',
      'Markdown (.md)',
      'Inkwell file (.json)',
    ]);
    expect(screen.getByRole('menuitem', { name: /Plain text/ })).toHaveFocus();
    await user.keyboard('{ArrowDown}{Enter}');

    expect(mockedNotes.exportNote).toHaveBeenCalledWith('n1', 'md');
    expect(jest.mocked(saveFile)).toHaveBeenCalledWith(file);
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'More actions: Plan' })).toHaveFocus();
  });

  it('says when the download fails', async () => {
    mockedNotes.exportNote.mockRejectedValue(apiError(404, 'NOTE_NOT_FOUND', 'Note not found'));
    const user = await openDownloadMenu();
    await user.click(screen.getByRole('menuitem', { name: /Inkwell file/ }));
    expect(
      await screen.findByText('Could not download the note. Note not found'),
    ).toBeInTheDocument();
    expect(jest.mocked(saveFile)).not.toHaveBeenCalled();
  });
});
