import { useEffect, useState } from 'react';
import { io } from 'socket.io-client';
import { authApi } from '../api/auth.api';
import { SOCKET_URL } from '../config';
import type { AppEvent } from '../types/realtime';
import { CLIENT_ID } from '../utils/clientId';
import { createEventBus, type EventBus } from '../utils/eventBus';

/** Long enough for a new cookie to arrive after a password change in another tab. */
export const RECONNECT_MS = 2_000;

/**
 * Keeps a socket open while a user is logged in and passes on the server's events, except those
 * this tab caused itself. Socket.IO reconnects by itself after a lost connection; this covers
 * the cases where the server ended or refused it.
 */
export function useSocket(userId: string | undefined): EventBus {
  const [bus] = useState(createEventBus);

  useEffect(() => {
    if (!userId) return undefined;
    // The httpOnly auth cookie goes along with the handshake.
    const socket = io(SOCKET_URL || window.location.origin, {
      withCredentials: true,
      forceNew: true,
      auth: { clientId: CLIENT_ID },
    });
    let active = true;
    let missed = false;
    let timer: ReturnType<typeof setTimeout> | undefined;

    const connectSoon = (): void => {
      if (!active) return;
      clearTimeout(timer);
      timer = setTimeout(() => socket.connect(), RECONNECT_MS);
    };

    socket.on('connect', () => {
      bus.emit('connected', { missed });
      missed = false;
    });
    socket.on('disconnect', (reason) => {
      missed = true;
      if (reason === 'io server disconnect') connectSoon();
    });
    socket.on('connect_error', () => {
      missed = true;
      // Active: the server can't be reached, and Socket.IO keeps trying.
      if (socket.active) return;
      // Refused. If the session is over, this request's 401 logs the tab out.
      authApi.me().then(connectSoon, connectSoon);
    });
    socket.onAny((event: string, payload: unknown, meta?: { clientId?: unknown }) => {
      if (meta?.clientId === CLIENT_ID) return;
      bus.emit(event as AppEvent, payload as never);
    });

    return () => {
      active = false;
      clearTimeout(timer);
      socket.off();
      socket.offAny();
      socket.disconnect();
    };
  }, [userId, bus]);

  return bus;
}
