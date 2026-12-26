import { expect } from 'chai';
import pino, { type Logger } from 'pino';
import { buildLoggerOptions } from '../../../src/config/logger';

describe('logger redaction', () => {
  let output: string;
  let log: Logger;

  beforeEach(() => {
    output = '';
    log = pino(buildLoggerOptions({ NODE_ENV: 'production', LOG_LEVEL: 'info' }), {
      write: (line: string) => {
        output += line;
      },
    });
  });

  const SECRETS = {
    password: 'leak-1',
    currentPassword: 'leak-2',
    newPassword: 'leak-3',
    passwordHash: 'leak-4',
    token: 'leak-5',
    tokenHash: 'leak-6',
    cookie: 'token=leak-7',
    authorization: 'Bearer leak-8',
    'set-cookie': ['token=leak-9'],
  };

  const { 'set-cookie': _, ...NO_SET_COOKIE } = SECRETS;

  for (const [where, fields] of [
    ['at the top', SECRETS],
    ['in an object', { body: SECRETS }],
    ['in a request', { req: { headers: NO_SET_COOKIE, body: NO_SET_COOKIE } }],
    ['in a response', { res: { headers: SECRETS } }],
  ] as const) {
    it(`hides passwords, tokens and cookies ${where}`, () => {
      log.info({ ...fields, userId: 'u1' }, 'test.event');

      expect(output).to.not.include('leak');
      expect(output.split('[REDACTED]').length).to.be.greaterThan(Object.keys(SECRETS).length - 1);
      expect(JSON.parse(output)).to.include({ userId: 'u1', msg: 'test.event' });
    });
  }

  it('hides them in child loggers too, and leaves the logged object as it was', () => {
    const user = { password: 'leak-1' };
    log.child({ token: 'leak-2' }).info({ user }, 'test.event');

    expect(output).to.not.include('leak');
    expect(user.password).to.equal('leak-1');
  });
});
