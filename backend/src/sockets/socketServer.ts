import type { Logger } from 'pino';
import { Server, type DefaultEventsMap } from 'socket.io';
import type { Authenticate } from '../middlewares/auth';
import { clientRoom, userRoom } from '../services/realtime.service';
import { UnauthorizedError } from '../utils/AppError';
import { parseClientId } from '../utils/clientContext';
import { readAuthCookie } from '../utils/cookies';

interface SocketData {
  userId: string;
}

export type RealtimeServer = Server<
  DefaultEventsMap,
  DefaultEventsMap,
  DefaultEventsMap,
  SocketData
>;

/** How often an open socket's session is checked again: it may have expired or been revoked. */
const RECHECK_MS = 5 * 60_000;

/** Clients only listen; nothing they send needs more than this. */
const MAX_MESSAGE_BYTES = 10_000;

/** The Socket.IO server, not attached to an HTTP server yet. */
export function createSocketServer(origins: string[]): RealtimeServer {
  return new Server({
    cors: { origin: origins, credentials: true },
    // CORS doesn't cover WebSockets: without this, another site could open one with the user's
    // cookie. Browsers always send Origin with a WebSocket; other clients may leave it out.
    allowRequest: ({ headers }, callback) => {
      callback(null, headers.origin === undefined || origins.includes(headers.origin));
    },
    serveClient: false,
    maxHttpBufferSize: MAX_MESSAGE_BYTES,
  });
}

export interface SocketAuthDeps {
  authenticate: Authenticate;
  log: Pick<Logger, 'info' | 'warn' | 'error'>;
  recheckMs?: number;
}

/** The error a refused client gets: its `data.code` is the API's error code. */
function refusal(err: unknown): Error & { data: { code: string } } {
  const code = err instanceof UnauthorizedError ? err.code : 'INTERNAL_ERROR';
  return Object.assign(new Error('Connection refused'), { data: { code } });
}

/**
 * Lets in only sockets with a valid session, by the same checks as requireAuth, and puts each
 * in its user's room.
 */
export function authenticateSockets(
  io: RealtimeServer,
  { authenticate, log, recheckMs = RECHECK_MS }: SocketAuthDeps,
): void {
  io.use((socket, next) => {
    authenticate(readAuthCookie(socket.handshake.headers.cookie))
      .then((user) => {
        socket.data.userId = user.id;
        next();
      })
      .catch((err: unknown) => {
        const refused = refusal(err);
        if (err instanceof UnauthorizedError) {
          log.warn({ code: refused.data.code }, 'socket.refused');
        } else {
          log.error({ err }, 'socket.auth_failed');
        }
        next(refused);
      });
  });

  io.on('connection', (socket) => {
    const { userId } = socket.data;
    const clientId = parseClientId(socket.handshake.auth.clientId);
    void socket.join(clientId ? [userRoom(userId), clientRoom(clientId)] : userRoom(userId));
    log.info({ userId, socketId: socket.id }, 'socket.connected');

    const recheck = setInterval(() => {
      authenticate(readAuthCookie(socket.handshake.headers.cookie)).catch((err: unknown) => {
        // A database problem doesn't end the session. A client whose cookie was renewed
        // meanwhile connects again with the new one.
        if (err instanceof UnauthorizedError) socket.disconnect(true);
      });
    }, recheckMs);
    recheck.unref();

    socket.on('disconnect', (reason) => {
      clearInterval(recheck);
      log.info({ userId, socketId: socket.id, reason }, 'socket.disconnected');
    });
  });
}
