import type { NextFunction, Request, Response } from 'express';
import type { Logger } from 'pino';
import sinon from 'sinon';

export interface MockLogger {
  info: sinon.SinonStub;
  warn: sinon.SinonStub;
  error: sinon.SinonStub;
  debug: sinon.SinonStub;
  fatal: sinon.SinonStub;
  child: sinon.SinonStub;
}

export function mockLogger(): MockLogger {
  const log: MockLogger = {
    info: sinon.stub(),
    warn: sinon.stub(),
    error: sinon.stub(),
    debug: sinon.stub(),
    fatal: sinon.stub(),
    child: sinon.stub(),
  };
  log.child.returns(log);
  return log;
}

export interface MockRequestOptions {
  method?: string;
  originalUrl?: string;
  params?: Record<string, unknown>;
  query?: Record<string, unknown>;
  body?: unknown;
  id?: string;
  log?: MockLogger;
  cookies?: Record<string, string>;
  /** Header names are matched case-insensitively by req.get(), as in Express. */
  headers?: Record<string, string>;
  user?: Request['user'];
}

/** A minimal Express request for unit tests, with a stubbed pino logger on req.log. */
export function mockRequest(options: MockRequestOptions = {}): Request & { log: MockLogger } {
  const headers = Object.fromEntries(
    Object.entries(options.headers ?? {}).map(([name, value]) => [name.toLowerCase(), value]),
  );
  const req = {
    method: options.method ?? 'GET',
    originalUrl: options.originalUrl ?? '/',
    params: options.params ?? {},
    query: options.query ?? {},
    body: options.body,
    id: options.id ?? 'test-request-id',
    log: options.log ?? mockLogger(),
    cookies: options.cookies ?? {},
    headers,
    user: options.user,
    get: (name: string): string | undefined => headers[name.toLowerCase()],
  };
  return req as unknown as Request & { log: MockLogger & Logger };
}

export interface MockResponse {
  status: sinon.SinonStub;
  json: sinon.SinonStub;
  send: sinon.SinonStub;
  setHeader: sinon.SinonStub;
  attachment: sinon.SinonStub;
  cookie: sinon.SinonStub;
  clearCookie: sinon.SinonStub;
  headersSent: boolean;
}

/** A minimal Express response whose methods chain, as in res.status(400).json(...). */
export function mockResponse(): Response & MockResponse {
  const res: MockResponse = {
    status: sinon.stub(),
    json: sinon.stub(),
    send: sinon.stub(),
    setHeader: sinon.stub(),
    attachment: sinon.stub(),
    cookie: sinon.stub(),
    clearCookie: sinon.stub(),
    headersSent: false,
  };
  for (const method of [
    res.status,
    res.json,
    res.send,
    res.attachment,
    res.cookie,
    res.clearCookie,
  ]) {
    method.returns(res);
  }
  return res as unknown as Response & MockResponse;
}

export function mockNext(): NextFunction & sinon.SinonSpy {
  return sinon.spy();
}
