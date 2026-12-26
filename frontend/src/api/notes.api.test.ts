import { api } from './client';
import { NOTES_PAGE_LIMIT, notesApi } from './notes.api';
import { buildNote, pageOf } from '../test-utils/renderApp';

jest.mock('./client', () => ({
  api: {
    get: jest.fn(),
    post: jest.fn(),
    put: jest.fn(),
    patch: jest.fn(),
    delete: jest.fn(),
    download: jest.fn(),
    upload: jest.fn(),
  },
}));

const mockedApi = jest.mocked(api);

describe('notesApi', () => {
  afterEach(() => jest.resetAllMocks());

  it('list asks for a page with the default limit', async () => {
    const page = pageOf([buildNote()]);
    mockedApi.get.mockResolvedValue(page);

    await expect(notesApi.list()).resolves.toBe(page);
    expect(mockedApi.get).toHaveBeenCalledWith('/notes', {
      params: { page: 1, limit: NOTES_PAGE_LIMIT },
    });

    await notesApi.list(3, { q: 'a&b', sort: 'title' }, 10);
    expect(mockedApi.get).toHaveBeenLastCalledWith('/notes', {
      params: { q: 'a&b', sort: 'title', page: 3, limit: 10 },
    });
  });

  it('get, create and update unwrap { note }', async () => {
    const note = buildNote();
    mockedApi.get.mockResolvedValue({ note });
    mockedApi.post.mockResolvedValue({ note });
    mockedApi.patch.mockResolvedValue({ note });

    await expect(notesApi.get('a/b')).resolves.toBe(note);
    expect(mockedApi.get).toHaveBeenCalledWith('/notes/a%2Fb');

    await expect(notesApi.create({ title: 'T' })).resolves.toBe(note);
    expect(mockedApi.post).toHaveBeenCalledWith('/notes', { title: 'T' });

    await expect(notesApi.update('n1', { content: '<p>x</p>' })).resolves.toBe(note);
    expect(mockedApi.patch).toHaveBeenCalledWith('/notes/n1', { content: '<p>x</p>' });
  });

  it('remove sends DELETE', async () => {
    mockedApi.delete.mockResolvedValue(null);
    await notesApi.remove('n1');
    expect(mockedApi.delete).toHaveBeenCalledWith('/notes/n1');
  });

  it('pin, archive, unarchive and restore PATCH the note and unwrap it', async () => {
    const note = buildNote();
    mockedApi.patch.mockResolvedValue({ note });

    mockedApi.put.mockResolvedValue({ note });
    await expect(notesApi.setLabels('n1', ['l1'])).resolves.toBe(note);
    expect(mockedApi.put).toHaveBeenCalledWith('/notes/n1/labels', { labelIds: ['l1'] });

    await expect(notesApi.setReminder('n1', '2027-01-05T08:00:00.000Z')).resolves.toBe(note);
    expect(mockedApi.put).toHaveBeenLastCalledWith('/notes/n1/reminder', {
      reminderAt: '2027-01-05T08:00:00.000Z',
    });
    mockedApi.delete.mockResolvedValueOnce({ note });
    await expect(notesApi.clearReminder('n1')).resolves.toBe(note);
    expect(mockedApi.delete).toHaveBeenLastCalledWith('/notes/n1/reminder');

    await expect(notesApi.setChecklistItem('n1', 'i 1', true)).resolves.toBe(note);
    expect(mockedApi.patch).toHaveBeenLastCalledWith('/notes/n1/checklist/i%201', {
      isChecked: true,
    });

    await expect(notesApi.setPinned('n1', true)).resolves.toBe(note);
    expect(mockedApi.patch).toHaveBeenLastCalledWith('/notes/n1/pin', { isPinned: true });
    await expect(notesApi.archive('n1')).resolves.toBe(note);
    expect(mockedApi.patch).toHaveBeenLastCalledWith('/notes/n1/archive');
    await expect(notesApi.unarchive('n1')).resolves.toBe(note);
    expect(mockedApi.patch).toHaveBeenLastCalledWith('/notes/n1/unarchive');
    await expect(notesApi.restore('n1')).resolves.toBe(note);
    expect(mockedApi.patch).toHaveBeenLastCalledWith('/notes/n1/restore');
  });

  it('deleteForever and emptyTrash send DELETE', async () => {
    mockedApi.delete.mockResolvedValueOnce(null).mockResolvedValueOnce({ deletedCount: 4 });

    await notesApi.deleteForever('n1');
    expect(mockedApi.delete).toHaveBeenCalledWith('/notes/n1/permanent');
    await expect(notesApi.emptyTrash()).resolves.toBe(4);
    expect(mockedApi.delete).toHaveBeenLastCalledWith('/notes/trash');
  });

  it('exports download a file, and import uploads one', async () => {
    const file = { filename: 'a.md', text: '# A' };
    mockedApi.download.mockResolvedValue(file);
    await expect(notesApi.exportNote('a/b', 'md')).resolves.toBe(file);
    expect(mockedApi.download).toHaveBeenCalledWith('/notes/a%2Fb/export', {
      params: { format: 'md' },
    });
    await notesApi.exportAll();
    expect(mockedApi.download).toHaveBeenLastCalledWith('/notes/export');

    const result = { imported: 1, skipped: 0, errors: [] };
    mockedApi.upload.mockResolvedValue(result);
    const upload = new File(['{}'], 'a.json');
    await expect(notesApi.importNotes(upload)).resolves.toBe(result);
    expect(mockedApi.upload).toHaveBeenCalledWith('/notes/import', upload);
  });

  it('attachments are uploaded with their progress, and removed by id', async () => {
    const note = buildNote();
    const file = new File(['x'], 'a.txt');
    const onProgress = jest.fn();
    mockedApi.upload.mockResolvedValue({ note });
    await expect(notesApi.addAttachment('a/b', file, onProgress)).resolves.toBe(note);
    const [url, sent, config] = mockedApi.upload.mock.calls[0] ?? [];
    expect([url, sent]).toEqual(['/notes/a%2Fb/attachments', file]);
    const progress = { loaded: 1, bytes: 1, lengthComputable: true };
    config?.onUploadProgress?.({ ...progress, progress: 0.4 });
    config?.onUploadProgress?.(progress);
    expect(onProgress.mock.calls).toEqual([[0.4], [0]]);

    mockedApi.delete.mockResolvedValue({ note });
    await expect(notesApi.removeAttachment('n1', 'f1')).resolves.toBe(note);
    expect(mockedApi.delete).toHaveBeenCalledWith('/notes/n1/attachments/f1');
  });
});
