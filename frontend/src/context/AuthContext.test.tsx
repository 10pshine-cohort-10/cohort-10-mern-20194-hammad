import { act, render, renderHook, screen, waitFor } from '@testing-library/react';
import type { ReactElement } from 'react';
import { authApi } from '../api/auth.api';
import { setUnauthorizedHandler } from '../api/client';
import { useAuth } from '../hooks/useAuth';
import { apiError, demoUser } from '../test-utils/renderApp';
import { AuthProvider } from './AuthContext';

jest.mock('../api/auth.api');
jest.mock('../api/client', () => ({
  ...jest.requireActual<typeof import('../api/client')>('../api/client'),
  setUnauthorizedHandler: jest.fn(),
}));

const mockedAuth = jest.mocked(authApi);
const mockedSetHandler = jest.mocked(setUnauthorizedHandler);

function Status(): ReactElement {
  const { status, user } = useAuth();
  return (
    <p>
      {status}:{user?.name ?? 'nobody'}
    </p>
  );
}

function renderStatus(): void {
  render(
    <AuthProvider>
      <Status />
    </AuthProvider>,
  );
}

/** The handler AuthProvider registered for 401 responses. */
function lastUnauthorizedHandler(): () => void {
  const handler = mockedSetHandler.mock.calls.map(([h]) => h).findLast(Boolean);
  if (!handler) throw new Error('No unauthorized handler registered');
  return () => handler(apiError(401, 'INVALID_TOKEN', 'Expired'));
}

describe('AuthProvider', () => {
  afterEach(() => jest.resetAllMocks());

  it('starts loading, then restores the session from /auth/me', async () => {
    mockedAuth.me.mockResolvedValue(demoUser);
    renderStatus();

    expect(screen.getByText('loading:nobody')).toBeInTheDocument();
    expect(await screen.findByText('authenticated:Ada Lovelace')).toBeInTheDocument();
  });

  it('becomes a guest when there is no session', async () => {
    mockedAuth.me.mockRejectedValue(apiError(401, 'AUTH_REQUIRED', 'Log in'));
    renderStatus();

    expect(await screen.findByText('guest:nobody')).toBeInTheDocument();
  });

  it('becomes a guest when any request gets a 401', async () => {
    mockedAuth.me.mockResolvedValue(demoUser);
    renderStatus();
    await screen.findByText('authenticated:Ada Lovelace');

    act(lastUnauthorizedHandler());

    expect(screen.getByText('guest:nobody')).toBeInTheDocument();
  });

  it('removes its 401 handler on unmount', () => {
    mockedAuth.me.mockReturnValue(new Promise(() => undefined));
    const { unmount } = render(<AuthProvider>{null}</AuthProvider>);
    unmount();
    expect(mockedSetHandler).toHaveBeenLastCalledWith(null);
  });

  it('login, register and logout update the user', async () => {
    mockedAuth.me.mockRejectedValue(apiError(401, 'AUTH_REQUIRED', 'Log in'));
    mockedAuth.login.mockResolvedValue(demoUser);
    mockedAuth.register.mockResolvedValue({ ...demoUser, name: 'Grace' });
    mockedAuth.logout.mockResolvedValue();

    const { result } = renderHook(() => useAuth(), { wrapper: AuthProvider });
    await waitFor(() => expect(result.current.status).toBe('guest'));

    await act(() => result.current.login({ email: 'ada@example.com', password: 'Demo1234' }));
    expect(result.current.user).toEqual(demoUser);
    expect(result.current.status).toBe('authenticated');

    await act(() =>
      result.current.register({ name: 'Grace', email: 'g@example.com', password: 'Demo1234' }),
    );
    expect(result.current.user?.name).toBe('Grace');

    await act(() => result.current.logout());
    expect(result.current.user).toBeNull();
    expect(result.current.status).toBe('guest');
  });

  it('logout forgets the user even if the request fails', async () => {
    mockedAuth.me.mockResolvedValue(demoUser);
    mockedAuth.logout.mockRejectedValue(apiError(0, 'NETWORK_ERROR', 'Offline'));

    const { result } = renderHook(() => useAuth(), { wrapper: AuthProvider });
    await waitFor(() => expect(result.current.status).toBe('authenticated'));

    await act(async () => {
      await expect(result.current.logout()).rejects.toThrow('Offline');
    });
    expect(result.current.status).toBe('guest');
  });

  it('useAuth throws outside the provider', () => {
    jest.spyOn(console, 'error').mockImplementation(() => undefined);
    expect(() => renderHook(() => useAuth())).toThrow('useAuth must be used inside <AuthProvider>');
  });
});
