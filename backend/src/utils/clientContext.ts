import { AsyncLocalStorage } from 'node:async_hooks';
import type { RequestHandler } from 'express';

/** Every tab makes up an id when it loads and sends it with its requests and its socket. */
export const CLIENT_ID_HEADER = 'X-Client-Id';

const CLIENT_ID_PATTERN = /^[\w-]{8,64}$/;

const storage = new AsyncLocalStorage<string | null>();

/** The value if it looks like a client id, or else null. It comes from outside. */
export function parseClientId(value: unknown): string | null {
  return typeof value === 'string' && CLIENT_ID_PATTERN.test(value) ? value : null;
}

/**
 * Remembers which tab sent the request while it is handled, so realtime events can name it
 * without every service passing it along.
 */
export const clientContext: RequestHandler = (req, _res, next) => {
  storage.run(parseClientId(req.get(CLIENT_ID_HEADER)), next);
};

/** The tab whose request is being handled; null in jobs and for clients that sent no id. */
export function currentClientId(): string | null {
  return storage.getStore() ?? null;
}
