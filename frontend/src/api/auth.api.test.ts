import { authApi } from './auth.api';
import { api } from './client';
import { demoUser } from '../test-utils/renderApp';

jest.mock('./client', () => ({
  api: { get: jest.fn(), post: jest.fn() },
}));

const mockedApi = jest.mocked(api);

describe('authApi', () => {
  afterEach(() => jest.resetAllMocks());

  it('register posts the input and returns the user', async () => {
    mockedApi.post.mockResolvedValue({ user: demoUser });
    const input = { name: 'Ada', email: 'ada@example.com', password: 'Demo1234' };

    await expect(authApi.register(input)).resolves.toEqual(demoUser);
    expect(mockedApi.post).toHaveBeenCalledWith('/auth/register', input);
  });

  it('login posts the credentials and returns the user', async () => {
    mockedApi.post.mockResolvedValue({ user: demoUser });
    const input = { email: 'ada@example.com', password: 'Demo1234' };

    await expect(authApi.login(input)).resolves.toEqual(demoUser);
    expect(mockedApi.post).toHaveBeenCalledWith('/auth/login', input);
  });

  it('logout posts to /auth/logout', async () => {
    mockedApi.post.mockResolvedValue(null);
    await authApi.logout();
    expect(mockedApi.post).toHaveBeenCalledWith('/auth/logout');
  });

  it('me reads the current user', async () => {
    mockedApi.get.mockResolvedValue({ user: demoUser });
    await expect(authApi.me()).resolves.toEqual(demoUser);
    expect(mockedApi.get).toHaveBeenCalledWith('/auth/me');
  });
});
