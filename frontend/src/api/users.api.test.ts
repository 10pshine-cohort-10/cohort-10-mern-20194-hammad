import { buildStats, demoUser } from '../test-utils/renderApp';
import { api } from './client';
import { usersApi } from './users.api';

jest.mock('./client', () => ({
  ...jest.requireActual<typeof import('./client')>('./client'),
  api: { get: jest.fn(), patch: jest.fn(), delete: jest.fn(), upload: jest.fn() },
}));

const mockedApi = jest.mocked(api);

describe('usersApi', () => {
  afterEach(() => jest.resetAllMocks());

  it('updateName patches the name', async () => {
    mockedApi.patch.mockResolvedValue({ user: demoUser });
    await expect(usersApi.updateName('Ada')).resolves.toEqual(demoUser);
    expect(mockedApi.patch).toHaveBeenCalledWith('/users/me', { name: 'Ada' });
  });

  it('updatePreferences patches only what changed', async () => {
    mockedApi.patch.mockResolvedValue({ user: demoUser });
    await expect(usersApi.updatePreferences({ theme: 'dark' })).resolves.toEqual(demoUser);
    expect(mockedApi.patch).toHaveBeenCalledWith('/users/me/preferences', { theme: 'dark' });
  });

  it('stats reads the counts', async () => {
    const stats = buildStats({ total: 2 });
    mockedApi.get.mockResolvedValue({ stats });
    await expect(usersApi.stats()).resolves.toEqual(stats);
    expect(mockedApi.get).toHaveBeenCalledWith('/users/me/stats');
  });

  it('changePassword patches both passwords', async () => {
    mockedApi.patch.mockResolvedValue({ user: demoUser });
    const input = { currentPassword: 'old-pass1', newPassword: 'new-pass1' };
    await usersApi.changePassword(input);
    expect(mockedApi.patch).toHaveBeenCalledWith('/users/me/password', input);
  });

  it('the profile picture is uploaded and removed', async () => {
    const file = new File(['x'], 'me.png');
    mockedApi.upload.mockResolvedValue({ user: demoUser });
    await expect(usersApi.setAvatar(file)).resolves.toEqual(demoUser);
    expect(mockedApi.upload).toHaveBeenCalledWith('/users/me/avatar', file);
    mockedApi.delete.mockResolvedValue({ user: demoUser });
    await expect(usersApi.removeAvatar()).resolves.toEqual(demoUser);
    expect(mockedApi.delete).toHaveBeenCalledWith('/users/me/avatar');
  });

  it('deleteAccount sends the password in the request body', async () => {
    mockedApi.delete.mockResolvedValue(null);
    await usersApi.deleteAccount('pw');
    expect(mockedApi.delete).toHaveBeenCalledWith('/users/me', { data: { password: 'pw' } });
  });
});
