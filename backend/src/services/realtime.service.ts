import type { RealtimeServer } from '../sockets/socketServer';
import type { RealtimeEvent, RealtimeEvents, RealtimeMeta } from '../types/realtime';
import { currentClientId } from '../utils/clientContext';

export interface RealtimeService {
  /** Tells every open tab of the user. Never waits, and never fails the request. */
  emitToUser<E extends RealtimeEvent>(userId: string, event: E, payload: RealtimeEvents[E]): void;
  /**
   * Closes the user's sockets when their sessions end (new password, deleted account), except
   * the one of the tab that asked for it, which gets a new session.
   */
  disconnectUser(userId: string): void;
}

/** What services that only report changes need. */
export type RealtimeEmitter = Pick<RealtimeService, 'emitToUser'>;

/** Tells nobody: for tests, scripts and an app without sockets. */
export const noRealtime: RealtimeService = {
  emitToUser: () => undefined,
  disconnectUser: () => undefined,
};

export const userRoom = (userId: string): string => `user:${userId}`;
export const clientRoom = (clientId: string): string => `client:${clientId}`;

export function createRealtimeService(io: Pick<RealtimeServer, 'to' | 'in'>): RealtimeService {
  return {
    emitToUser(userId, event, payload) {
      const meta: RealtimeMeta = { clientId: currentClientId() };
      io.to(userRoom(userId)).emit(event, payload, meta);
    },

    disconnectUser(userId) {
      const sockets = io.in(userRoom(userId));
      const clientId = currentClientId();
      (clientId ? sockets.except(clientRoom(clientId)) : sockets).disconnectSockets(true);
    },
  };
}
