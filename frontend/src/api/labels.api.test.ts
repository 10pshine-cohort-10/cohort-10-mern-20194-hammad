import { api } from './client';

// jest.setup.ts mocks the labels API for every test; this file tests the real one.
jest.unmock('./labels.api');
jest.mock('./client', () => ({
  api: { get: jest.fn(), post: jest.fn(), put: jest.fn(), patch: jest.fn(), delete: jest.fn() },
}));

const { labelsApi } = jest.requireActual<typeof import('./labels.api')>('./labels.api');
const mockedApi = jest.mocked(api);

describe('labelsApi', () => {
  const label = { id: 'a/b', name: 'Work' };

  it('lists, creates, renames and deletes labels, unwrapping the payload', async () => {
    mockedApi.get.mockResolvedValue({ labels: [label] });
    await expect(labelsApi.list()).resolves.toEqual([label]);
    expect(mockedApi.get).toHaveBeenCalledWith('/labels');

    mockedApi.post.mockResolvedValue({ label });
    await expect(labelsApi.create('Work')).resolves.toBe(label);
    expect(mockedApi.post).toHaveBeenCalledWith('/labels', { name: 'Work' });

    mockedApi.patch.mockResolvedValue({ label });
    await expect(labelsApi.rename('a/b', 'Job')).resolves.toBe(label);
    expect(mockedApi.patch).toHaveBeenCalledWith('/labels/a%2Fb', { name: 'Job' });

    mockedApi.delete.mockResolvedValue({ notesUpdated: 3 });
    await expect(labelsApi.remove('a/b')).resolves.toBe(3);
    expect(mockedApi.delete).toHaveBeenCalledWith('/labels/a%2Fb');
  });
});
