import { act, renderHook, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { authApi } from '../api/auth.api';
import { notesApi } from '../api/notes.api';
import { usersApi } from '../api/users.api';
import { useTheme } from '../hooks/useTheme';
import { apiError, buildNote, demoUser, pageOf, renderAt } from '../test-utils/renderApp';
import type { Preferences, User } from '../types/models';
import { readPreferences, writePreferences } from '../utils/storage';

jest.mock('../api/auth.api');
jest.mock('../api/notes.api');
jest.mock('../api/users.api');
const mockedAuth = jest.mocked(authApi);
const mockedUsers = jest.mocked(usersApi);

const shown = (): string | undefined => document.documentElement.dataset.theme;
const userWith = (preferences: Preferences): User => ({ ...demoUser, preferences });
const themeButton = (): HTMLElement => screen.getByRole('button', { name: /^Theme:/ });

/** A fake system setting that can change while the app is open. */
function mockSystemDark(initial: boolean): (dark: boolean) => void {
  let dark = initial;
  const listeners = new Set<() => void>();
  window.matchMedia = jest.fn().mockImplementation((query: string) => ({
    get matches() {
      return query.includes('dark') && dark;
    },
    addEventListener: (_type: string, listener: () => void) => listeners.add(listener),
    removeEventListener: (_type: string, listener: () => void) => listeners.delete(listener),
  }));
  return (next) => {
    dark = next;
    listeners.forEach((listener) => listener());
  };
}

async function openApp(preferences: Preferences): Promise<ReturnType<typeof userEvent.setup>> {
  mockedAuth.me.mockResolvedValue(userWith(preferences));
  jest.mocked(notesApi).list.mockResolvedValue(pageOf([buildNote({ title: 'Plan' })]));
  const user = userEvent.setup();
  renderAt('/');
  await screen.findByRole('list', { name: 'Notes' });
  return user;
}

describe('ThemeProvider', () => {
  afterEach(() => {
    jest.resetAllMocks();
    localStorage.clear();
    delete (window as { matchMedia?: unknown }).matchMedia;
  });

  it('starts from this browser’s copy, then uses the account’s preferences', async () => {
    writePreferences({ theme: 'dark', viewMode: 'grid' });
    let restore: (user: User) => void = () => undefined;
    mockedAuth.me.mockReturnValue(new Promise((resolve) => (restore = resolve)));
    jest.mocked(notesApi).list.mockResolvedValue(pageOf([buildNote()]));
    renderAt('/');
    expect(shown()).toBe('dark');

    act(() => restore(userWith({ theme: 'light', viewMode: 'list' })));

    expect(await screen.findByRole('list', { name: 'Notes' })).toHaveClass('list');
    expect(shown()).toBe('light');
    expect(readPreferences()).toEqual({ theme: 'light', viewMode: 'list' });
    expect(mockedUsers.updatePreferences).not.toHaveBeenCalled();
  });

  it('follows the system while the theme is "system", and only then', async () => {
    const setSystemDark = mockSystemDark(false);
    mockedUsers.updatePreferences.mockResolvedValue(demoUser);
    const user = await openApp({ theme: 'system', viewMode: 'grid' });
    expect(shown()).toBe('light');
    act(() => setSystemDark(true));
    expect(shown()).toBe('dark');

    await user.click(themeButton());
    expect(shown()).toBe('light');
    act(() => setSystemDark(false));
    act(() => setSystemDark(true));
    expect(shown()).toBe('light');
  });

  it('the theme button changes the page, this browser and the account', async () => {
    mockedUsers.updatePreferences.mockResolvedValue(demoUser);
    const user = await openApp({ theme: 'system', viewMode: 'grid' });

    await user.click(screen.getByRole('button', { name: 'Theme: system. Switch to dark' }));

    expect(shown()).toBe('dark');
    expect(readPreferences().theme).toBe('dark');
    expect(mockedUsers.updatePreferences).toHaveBeenCalledWith({ theme: 'dark' });
    expect(
      screen.getByRole('button', { name: 'Theme: dark. Switch to light' }),
    ).toBeInTheDocument();
  });

  it('the view button switches between a grid and a list', async () => {
    mockedUsers.updatePreferences.mockResolvedValue(demoUser);
    const user = await openApp({ theme: 'light', viewMode: 'grid' });
    expect(screen.getByRole('list', { name: 'Notes' })).not.toHaveClass('list');

    await user.click(screen.getByRole('button', { name: 'Show notes as a list' }));
    expect(screen.getByRole('list', { name: 'Notes' })).toHaveClass('list');
    expect(mockedUsers.updatePreferences).toHaveBeenLastCalledWith({ viewMode: 'list' });

    await user.click(screen.getByRole('button', { name: 'Show notes as a grid' }));
    expect(screen.getByRole('list', { name: 'Notes' })).not.toHaveClass('list');
    expect(mockedUsers.updatePreferences).toHaveBeenLastCalledWith({ viewMode: 'grid' });
  });

  it('goes back and says so when saving fails', async () => {
    mockedUsers.updatePreferences.mockRejectedValue(apiError(0, 'NETWORK_ERROR', 'Offline'));
    const user = await openApp({ theme: 'light', viewMode: 'grid' });

    await user.click(screen.getByRole('button', { name: 'Show notes as a list' }));

    expect(await screen.findByText('Could not save the view. Offline')).toBeInTheDocument();
    expect(screen.getByRole('list', { name: 'Notes' })).not.toHaveClass('list');
    expect(readPreferences().viewMode).toBe('grid');
  });

  it('saves quick changes one at a time, ending on the last one', async () => {
    let finishFirst: (user: User) => void = () => undefined;
    mockedUsers.updatePreferences
      .mockReturnValueOnce(new Promise((resolve) => (finishFirst = resolve)))
      .mockResolvedValue(demoUser);
    const user = await openApp({ theme: 'system', viewMode: 'grid' });

    await user.click(themeButton()); // dark: being saved
    await user.click(themeButton()); // light: waits, and is out of date before its turn
    await user.click(themeButton()); // system
    expect(mockedUsers.updatePreferences).toHaveBeenCalledTimes(1);

    await act(async () => {
      finishFirst(demoUser);
      await Promise.resolve();
    });
    await waitFor(() => expect(mockedUsers.updatePreferences).toHaveBeenCalledTimes(2));
    expect(mockedUsers.updatePreferences).toHaveBeenLastCalledWith({ theme: 'system' });
    expect(themeButton()).toHaveAccessibleName('Theme: system. Switch to dark');
  });

  it('a late failure after logging out changes nothing', async () => {
    let fail: (err: Error) => void = () => undefined;
    mockedUsers.updatePreferences.mockReturnValue(
      new Promise((_resolve, reject) => (fail = reject)),
    );
    mockedAuth.logout.mockResolvedValue();
    const user = await openApp({ theme: 'light', viewMode: 'grid' });

    await user.click(themeButton());
    const chosen = readPreferences().theme;
    await user.click(screen.getByRole('button', { name: /Account menu/ }));
    await user.click(screen.getByRole('menuitem', { name: 'Log out' }));
    await screen.findByRole('heading', { name: 'Welcome back' });
    await act(async () => {
      fail(new Error('Offline'));
      await Promise.resolve();
    });

    expect(readPreferences().theme).toBe(chosen);
    expect(screen.queryByText(/Could not save/)).not.toBeInTheDocument();
  });

  it('useTheme throws outside the provider', () => {
    jest.spyOn(console, 'error').mockImplementation(() => undefined);
    expect(() => renderHook(() => useTheme())).toThrow(
      'useTheme must be used inside <ThemeProvider>',
    );
  });
});
