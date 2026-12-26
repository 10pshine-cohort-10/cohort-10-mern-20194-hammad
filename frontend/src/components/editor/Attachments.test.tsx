import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { authApi } from '../../api/auth.api';
import { notesApi } from '../../api/notes.api';
import { apiError, buildNote, demoUser, pageOf, renderAt } from '../../test-utils/renderApp';
import type { Attachment, Note } from '../../types/models';
import { downloadFrom } from '../../utils/download';

jest.mock('../../api/auth.api');
jest.mock('../../api/notes.api');
jest.mock('../../utils/download', () => ({
  ...jest.requireActual<typeof import('../../utils/download')>('../../utils/download'),
  downloadFrom: jest.fn(),
}));
jest.mock('./RichTextEditor', () =>
  jest.requireActual<typeof import('../../test-utils/mockRichTextEditor')>(
    '../../test-utils/mockRichTextEditor',
  ),
);
const mockedNotes = jest.mocked(notesApi);

const attachment = (name: string, kind: Attachment['kind'] = 'file'): Attachment => ({
  id: `id-${name}`,
  url: `https://cdn.test/${name}`,
  kind,
  originalName: name,
  mimeType: 'x/y',
  sizeBytes: 2048,
});
const file = (name: string): File => new File(['x'], name);
const photo = attachment('beach.png', 'image');
const ticket = attachment('ticket.pdf');

type User = ReturnType<typeof userEvent.setup>;

async function openEditor(note: Note | null, path?: string): Promise<User> {
  jest.mocked(authApi).me.mockResolvedValue(demoUser);
  mockedNotes.list.mockResolvedValue(pageOf(note ? [note] : []));
  const user = userEvent.setup({ applyAccept: false });
  renderAt(path ?? (note ? `/notes/${note.id}` : '/notes/new'));
  await screen.findByRole('dialog', { name: note ? 'Edit note' : 'New note' });
  return user;
}

const files = (): HTMLElement => screen.getByRole('list', { name: 'Attachments' });
const input = (): HTMLElement => screen.getByTestId('attach-files');

describe('Attachments in the editor', () => {
  afterEach(() => jest.resetAllMocks());

  it('uploads to an existing note at once, one by one, with progress', async () => {
    const note = buildNote({ title: 'Trip' });
    const answers: ((note: Note) => void)[] = [];
    mockedNotes.addAttachment.mockImplementation(
      () => new Promise((resolve) => answers.push(resolve)),
    );
    const user = await openEditor(note);
    const click = jest.spyOn(input(), 'click');
    await user.click(screen.getByRole('button', { name: 'Attach files' }));
    expect(click).toHaveBeenCalled();

    await user.upload(input(), [file('beach.png'), file('ticket.pdf')]);
    expect(within(files()).getAllByRole('listitem')).toHaveLength(2);
    expect(mockedNotes.addAttachment).toHaveBeenCalledTimes(1);
    const progress = screen.getByRole('progressbar', { name: 'Uploading beach.png' });
    const onProgress = mockedNotes.addAttachment.mock.calls[0]?.[2];
    act(() => onProgress?.(0.4));
    expect(progress).toHaveAttribute('value', '0.4');
    act(() => onProgress?.(1));
    expect(progress).not.toHaveAttribute('value');

    await act(async () => {
      answers[0]?.({ ...note, attachments: [photo] });
      await Promise.resolve();
    });
    expect(within(files()).getByRole('link', { name: /beach.png/ })).toHaveAttribute(
      'href',
      photo.url,
    );
    await waitFor(() => expect(mockedNotes.addAttachment).toHaveBeenCalledTimes(2));
    await act(async () => {
      answers[1]?.({ ...note, attachments: [photo, ticket] });
      await Promise.resolve();
    });
    expect(within(files()).getAllByRole('link')).toHaveLength(2);
    expect(screen.queryByRole('progressbar')).not.toBeInTheDocument();

    // Nothing else changed, so closing doesn't ask. The card has the banner and the count.
    await user.click(screen.getByRole('button', { name: 'Cancel' }));
    const card = screen.getByRole('article', { name: 'Trip' });
    expect(card.querySelector('img')).toHaveAttribute('src', photo.url);
    expect(card).toHaveTextContent('2 attachments');
  });

  it('says when an upload fails', async () => {
    mockedNotes.addAttachment.mockRejectedValue(apiError(502, 'UPLOAD_FAILED', 'Try again.'));
    const user = await openEditor(buildNote());
    await user.upload(input(), file('ticket.pdf'));
    expect(
      await screen.findByText('Could not attach “ticket.pdf”. Try again.'),
    ).toBeInTheDocument();
    expect(screen.queryByRole('list', { name: 'Attachments' })).not.toBeInTheDocument();
  });

  it('refuses wrong files, and more than five', async () => {
    const note = buildNote({ attachments: ['1', '2', '3', '4'].map((n) => attachment(n)) });
    const user = await openEditor(note);
    await user.upload(input(), file('a.exe'));
    expect(screen.getByRole('alert')).toHaveTextContent('“a.exe” can’t be attached');
    expect(mockedNotes.addAttachment).not.toHaveBeenCalled();

    mockedNotes.addAttachment.mockResolvedValue({
      ...note,
      attachments: [...note.attachments, ticket],
    });
    await user.upload(input(), [file('ticket.pdf'), file('b.pdf')]);
    expect(screen.getByRole('alert')).toHaveTextContent('at most 5 attachments');
    expect(mockedNotes.addAttachment).toHaveBeenCalledTimes(1);
    expect(await screen.findByRole('link', { name: /ticket.pdf/ })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Attach files' })).toBeDisabled();
  });

  it('downloads a file, and says when that fails', async () => {
    const picture = {
      ...photo,
      url: 'https://res.cloudinary.com/c/image/upload/v1/beach.png',
    };
    const user = await openEditor(buildNote({ attachments: [picture, ticket] }));
    await user.click(screen.getByRole('button', { name: 'Download beach.png' }));
    expect(downloadFrom).toHaveBeenCalledWith(
      'https://res.cloudinary.com/c/image/upload/fl_original/v1/beach.png',
      'beach.png',
    );
    const button = screen.getByRole('button', { name: 'Download ticket.pdf' });
    await user.click(button);
    expect(downloadFrom).toHaveBeenCalledWith(ticket.url, 'ticket.pdf');

    jest.mocked(downloadFrom).mockRejectedValue(new Error('Gone.'));
    await user.click(button);
    expect(await screen.findByText('Could not download “ticket.pdf”. Gone.')).toBeInTheDocument();
  });

  it('removes an attachment after asking', async () => {
    const note = buildNote({ attachments: [photo, ticket] });
    mockedNotes.removeAttachment.mockRejectedValueOnce(apiError(0, 'NETWORK_ERROR', 'Offline'));
    const user = await openEditor(note);
    const remove = async (answer: string): Promise<void> => {
      await user.click(screen.getByRole('button', { name: 'Remove ticket.pdf' }));
      const dialog = screen.getByRole('dialog', { name: 'Remove attachment?' });
      expect(dialog).toHaveTextContent('“ticket.pdf” will be deleted for good');
      await user.click(within(dialog).getByRole('button', { name: answer }));
    };

    await remove('Cancel');
    expect(mockedNotes.removeAttachment).not.toHaveBeenCalled();
    await remove('Remove');
    expect(await screen.findByText('Could not remove the attachment. Offline')).toBeInTheDocument();
    expect(within(files()).getAllByRole('listitem')).toHaveLength(2);

    mockedNotes.removeAttachment.mockResolvedValue({ ...note, attachments: [photo] });
    await remove('Remove');
    await waitFor(() => expect(within(files()).getAllByRole('listitem')).toHaveLength(1));
    expect(mockedNotes.removeAttachment).toHaveBeenLastCalledWith(note.id, ticket.id);
    expect(screen.getByRole('dialog', { name: 'Edit note' })).toHaveFocus();
  });

  it('a new note’s files wait until it is saved', async () => {
    const created = buildNote({ title: 'Trip' });
    mockedNotes.create.mockResolvedValue(created);
    mockedNotes.addAttachment
      .mockResolvedValueOnce({ ...created, attachments: [photo] })
      .mockRejectedValueOnce(apiError(502, 'UPLOAD_FAILED', 'Try again.'));
    const user = await openEditor(null);
    await user.upload(input(), [file('oops.txt'), file('beach.png'), file('ticket.pdf')]);
    expect(within(files()).getAllByText('Uploads when you save')).toHaveLength(3);
    await user.click(screen.getByRole('button', { name: 'Remove oops.txt' }));
    expect(within(files()).getAllByRole('listitem')).toHaveLength(2);

    // They count as unsaved changes, but a note needs some text.
    await user.click(screen.getByRole('button', { name: 'Cancel' }));
    await user.click(screen.getByRole('button', { name: 'Keep editing' }));
    await user.click(screen.getByRole('button', { name: 'Save' }));
    expect(screen.getByRole('alert')).toHaveTextContent('Add a title or some text first.');
    expect(mockedNotes.create).not.toHaveBeenCalled();

    await user.type(screen.getByRole('textbox', { name: 'Title' }), 'Trip');
    await user.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(mockedNotes.addAttachment.mock.calls.map(([id, sent]) => [id, sent.name])).toEqual([
      [created.id, 'beach.png'],
      [created.id, 'ticket.pdf'],
    ]);
    expect(screen.getByText('Note saved')).toBeInTheDocument();
    expect(screen.getByText('Could not attach “ticket.pdf”. Try again.')).toBeInTheDocument();
    expect(screen.getByRole('article', { name: 'Trip' })).toHaveTextContent('1 attachment');
  });

  it('keeps the new files of a note that is not in the list', async () => {
    const note = buildNote({ title: 'Far away' });
    mockedNotes.get.mockResolvedValue(note);
    mockedNotes.addAttachment.mockResolvedValue({ ...note, attachments: [ticket] });
    jest.mocked(authApi).me.mockResolvedValue(demoUser);
    mockedNotes.list.mockResolvedValue(pageOf([]));
    const user = userEvent.setup();
    renderAt(`/notes/${note.id}`);
    await screen.findByRole('dialog', { name: 'Edit note' });
    await user.upload(input(), file('ticket.pdf'));
    expect(await screen.findByRole('link', { name: /ticket.pdf/ })).toBeInTheDocument();
  });
});
