import { api } from './client';
import { NOTES_PAGE_LIMIT, notesApi } from './notes.api';
import { buildNote, pageOf } from '../test-utils/renderApp';

jest.mock('./client', () => ({
  api: { get: jest.fn(), post: jest.fn(), patch: jest.fn(), delete: jest.fn() },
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
});
