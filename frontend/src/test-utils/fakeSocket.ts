import type { RealtimeEvents } from '../types/realtime';

type Handler = (...args: unknown[]) => void;

/** Stands in for a Socket.IO client: a test plays the server. */
export class FakeSocket {
  /** What Socket.IO calls "will reconnect by itself". */
  active = true;
  connectCalls = 0;
  disconnected = false;
  private handlers = new Map<string, Handler[]>();
  private anyHandlers: Handler[] = [];

  constructor(
    readonly url: string,
    readonly options: { auth: { clientId: string }; withCredentials: boolean },
  ) {}

  on(event: string, handler: Handler): void {
    this.handlers.set(event, [...(this.handlers.get(event) ?? []), handler]);
  }
  onAny(handler: Handler): void {
    this.anyHandlers.push(handler);
  }
  off(): void {
    this.handlers.clear();
  }
  offAny(): void {
    this.anyHandlers = [];
  }
  connect(): void {
    this.connectCalls += 1;
  }
  disconnect(): void {
    this.disconnected = true;
  }

  /** Something that happens to the connection: connect, disconnect, connect_error. */
  happen(event: string, ...args: unknown[]): void {
    this.handlers.get(event)?.forEach((handler) => handler(...args));
  }
  /** An event from the server, caused by another tab unless a client id is given. */
  receive<E extends keyof RealtimeEvents>(
    event: E,
    payload: RealtimeEvents[E],
    clientId: string | null = 'another-tab',
  ): void {
    this.anyHandlers.forEach((handler) => handler(event, payload, { clientId }));
  }
}

const sockets: FakeSocket[] = [];

/** Replaces socket.io-client's io() in every test (src/__mocks__/socket.io-client.ts). */
export function io(url: string, options: FakeSocket['options']): FakeSocket {
  const socket = new FakeSocket(url, options);
  sockets.push(socket);
  return socket;
}

/** The socket the app opened last. */
export function lastSocket(): FakeSocket {
  const socket = sockets.at(-1);
  if (!socket) throw new Error('The app has not opened a socket');
  return socket;
}
