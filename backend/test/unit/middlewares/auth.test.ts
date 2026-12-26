import { expect } from 'chai';
import sinon from 'sinon';
import { createRequireAuth, extractToken } from '../../../src/middlewares/auth';
import { AppError, UnauthorizedError } from '../../../src/utils/AppError';
import { buildUserRecord } from '../../helpers/factories';
import { mockLogger, mockNext, mockRequest, mockResponse } from '../../helpers/mockReqRes';

function setup(): {
  requireAuth: ReturnType<typeof createRequireAuth>;
  tokens: { sign: sinon.SinonStub; verify: sinon.SinonStub };
  users: { findById: sinon.SinonStub };
} {
  const tokens = { sign: sinon.stub(), verify: sinon.stub() };
  const users = { findById: sinon.stub() };
  return { requireAuth: createRequireAuth({ tokens, users }), tokens, users };
}

/** Runs the middleware and resolves with whatever it passed to next(). */
async function run(
  requireAuth: ReturnType<typeof createRequireAuth>,
  req: ReturnType<typeof mockRequest>,
): Promise<unknown> {
  const next = mockNext();
  requireAuth(req, mockResponse(), next);
  await new Promise((resolve) => setImmediate(resolve));
  expect(next).to.have.been.calledOnce;
  return next.firstCall.args[0];
}

async function expectUnauthorized(
  requireAuth: ReturnType<typeof createRequireAuth>,
  req: ReturnType<typeof mockRequest>,
  code: string,
): Promise<void> {
  const err = await run(requireAuth, req);
  expect(err).to.be.instanceOf(UnauthorizedError);
  expect((err as AppError).code).to.equal(code);
  expect(req.user).to.equal(undefined);
}

describe('extractToken', () => {
  it('prefers the auth cookie', () => {
    const req = mockRequest({
      cookies: { token: 'from-cookie' },
      headers: { Authorization: 'Bearer from-header' },
    });
    expect(extractToken(req)).to.equal('from-cookie');
  });

  it('falls back to a Bearer header (any case)', () => {
    expect(extractToken(mockRequest({ headers: { authorization: 'bearer abc.def' } }))).to.equal(
      'abc.def',
    );
  });

  it('returns undefined for no token, an empty cookie or a non-Bearer header', () => {
    expect(extractToken(mockRequest())).to.equal(undefined);
    expect(extractToken(mockRequest({ cookies: { token: '' } }))).to.equal(undefined);
    expect(extractToken(mockRequest({ headers: { authorization: 'Basic dXNlcg==' } }))).to.equal(
      undefined,
    );
  });
});

describe('requireAuth middleware', () => {
  it('sets req.user, tags the logger with the userId and calls next()', async () => {
    const { requireAuth, tokens, users } = setup();
    const user = buildUserRecord({ tokenVersion: 2 });
    tokens.verify.returns({ sub: user.id, tv: 2 });
    users.findById.resolves(user);
    const log = mockLogger();
    const req = mockRequest({ cookies: { token: 'jwt' }, log });

    expect(await run(requireAuth, req)).to.equal(undefined);
    expect(tokens.verify).to.have.been.calledOnceWithExactly('jwt');
    expect(req.user).to.deep.equal({ id: user.id, name: user.name, email: user.email });
    expect(log.child).to.have.been.calledOnceWithExactly({ userId: user.id });
  });

  it('rejects a request without a token (AUTH_REQUIRED)', async () => {
    const { requireAuth, tokens } = setup();
    await expectUnauthorized(requireAuth, mockRequest(), 'AUTH_REQUIRED');
    expect(tokens.verify).to.not.have.been.called;
  });

  it('rejects an invalid or expired token (INVALID_TOKEN)', async () => {
    const { requireAuth, tokens } = setup();
    tokens.verify.throws(new UnauthorizedError('bad', 'INVALID_TOKEN'));
    await expectUnauthorized(
      requireAuth,
      mockRequest({ cookies: { token: 'x' } }),
      'INVALID_TOKEN',
    );
  });

  it('rejects a token for a user who no longer exists (INVALID_TOKEN)', async () => {
    const { requireAuth, tokens, users } = setup();
    tokens.verify.returns({ sub: 'deleted-user', tv: 0 });
    users.findById.resolves(null);
    await expectUnauthorized(
      requireAuth,
      mockRequest({ cookies: { token: 'x' } }),
      'INVALID_TOKEN',
    );
  });

  it('rejects a token from before a tokenVersion bump (SESSION_REVOKED)', async () => {
    const { requireAuth, tokens, users } = setup();
    const user = buildUserRecord({ tokenVersion: 3 });
    tokens.verify.returns({ sub: user.id, tv: 2 });
    users.findById.resolves(user);
    await expectUnauthorized(
      requireAuth,
      mockRequest({ cookies: { token: 'x' } }),
      'SESSION_REVOKED',
    );
  });

  it('passes database errors on to the error handler', async () => {
    const { requireAuth, tokens, users } = setup();
    tokens.verify.returns({ sub: 'id', tv: 0 });
    const dbError = new Error('connection lost');
    users.findById.rejects(dbError);

    expect(await run(requireAuth, mockRequest({ cookies: { token: 'x' } }))).to.equal(dbError);
  });
});
