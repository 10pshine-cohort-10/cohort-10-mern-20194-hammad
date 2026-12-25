import { act, renderHook } from '@testing-library/react';
import { authApi } from '../api/auth.api';
import { apiError, demoUser } from '../test-utils/renderApp';
import { lastSocket } from '../test-utils/fakeSocket';
import { CLIENT_ID } from '../utils/clientId';
import { RECONNECT_MS, useSocket } from './useSocket';

jest.mock('../api/auth.api');
const me = jest.mocked(authApi).me;

const wait = (ms: number): Promise<void> => act(() => jest.advanceTimersByTimeAsync(ms));

describe('useSocket', () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => {
    jest.useRealTimers();
    jest.resetAllMocks();
  });

  it('connects with the cookie and this tab’s id, and disconnects on logout', () => {
    let userId: string | undefined = 'u1';
    const { rerender } = renderHook(() => useSocket(userId));
    const socket = lastSocket();
    expect(socket.options).toMatchObject({ withCredentials: true, auth: { clientId: CLIENT_ID } });
    expect(CLIENT_ID).toMatch(/^[0-9a-f]{32}$/);

    userId = undefined;
    rerender();
    expect(socket.disconnected).toBe(true);
    expect(lastSocket()).toBe(socket);
  });

  it('passes on events from elsewhere, not the ones this tab caused', () => {
    const { result } = renderHook(() => useSocket('u1'));
    const heard = jest.fn();
    const stop = result.current.on('reminder:due', heard);

    lastSocket().receive('reminder:due', { noteId: 'mine' }, CLIENT_ID);
    lastSocket().receive('reminder:due', { noteId: 'other' });
    lastSocket().receive('reminder:due', { noteId: 'job' }, null);
    expect(heard.mock.calls).toEqual([[{ noteId: 'other' }], [{ noteId: 'job' }]]);

    stop();
    lastSocket().receive('reminder:due', { noteId: 'late' });
    expect(heard).toHaveBeenCalledTimes(2);
  });

  it('says whether events may have been missed', () => {
    const { result } = renderHook(() => useSocket('u1'));
    const heard = jest.fn();
    result.current.on('connected', heard);
    lastSocket().happen('connect');
    lastSocket().happen('disconnect', 'transport close');
    lastSocket().happen('connect');
    lastSocket().happen('connect_error');
    lastSocket().happen('connect');
    expect(heard.mock.calls).toEqual([[{ missed: false }], [{ missed: true }], [{ missed: true }]]);
    // Socket.IO reconnected by itself, and nobody asked for the session.
    expect(lastSocket().connectCalls).toBe(0);
    expect(me).not.toHaveBeenCalled();
  });

  it('connects again after the server closed it', async () => {
    renderHook(() => useSocket('u1'));
    lastSocket().happen('disconnect', 'io server disconnect');
    expect(lastSocket().connectCalls).toBe(0);
    await wait(RECONNECT_MS);
    expect(lastSocket().connectCalls).toBe(1);
  });

  it('when refused, checks the session (a 401 logs out) and tries again if it is fine', async () => {
    me.mockResolvedValue(demoUser);
    renderHook(() => useSocket('u1'));
    lastSocket().active = false;
    lastSocket().happen('connect_error');
    expect(me).toHaveBeenCalledTimes(1);
    await wait(RECONNECT_MS);
    expect(lastSocket().connectCalls).toBe(1);
  });

  it('does not try again once logged out', async () => {
    me.mockRejectedValue(apiError(401, 'SESSION_REVOKED', 'Your session has ended'));
    const { unmount } = renderHook(() => useSocket('u1'));
    lastSocket().active = false;
    lastSocket().happen('connect_error');
    unmount();
    await wait(RECONNECT_MS * 2);
    expect(lastSocket().connectCalls).toBe(0);
  });
});
