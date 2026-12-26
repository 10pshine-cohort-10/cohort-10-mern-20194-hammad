import { expect } from 'chai';
import sinon from 'sinon';
import { createAuthController, emailDomain } from '../../../src/controllers/auth.controller';
import { toPublicUser } from '../../../src/types/user';
import { AppError, UnauthorizedError } from '../../../src/utils/AppError';
import { AUTH_COOKIE_NAME } from '../../../src/utils/cookies';
import { buildUserRecord } from '../../helpers/factories';
import { mockNext, mockRequest, mockResponse } from '../../helpers/mockReqRes';

const cookie = { secure: false, maxAgeMs: 60_000 };

function setup(): {
  controller: ReturnType<typeof createAuthController>;
  authService: {
    register: sinon.SinonStub;
    login: sinon.SinonStub;
    getCurrentUser: sinon.SinonStub;
  };
  verification: { resend: sinon.SinonStub; verify: sinon.SinonStub };
  passwordReset: { requestReset: sinon.SinonStub; reset: sinon.SinonStub };
} {
  const authService = {
    register: sinon.stub(),
    login: sinon.stub(),
    getCurrentUser: sinon.stub(),
  };
  const verification = { resend: sinon.stub().resolves(), verify: sinon.stub() };
  const passwordReset = { requestReset: sinon.stub().resolves(), reset: sinon.stub() };
  const controller = createAuthController({ authService, verification, passwordReset, cookie });
  return { controller, authService, verification, passwordReset };
}

/** Lets an asyncHandler-wrapped handler settle. */
const flush = (): Promise<void> => new Promise((resolve) => setImmediate(resolve));

describe('emailDomain', () => {
  it('returns only the part after the @', () => {
    expect(emailDomain('ada@example.com')).to.equal('example.com');
    expect(emailDomain('no-at-sign')).to.equal('unknown');
  });
});

describe('auth controller', () => {
  const user = toPublicUser(buildUserRecord());

  it('register: 201 with the user, sets the cookie and logs user.registered', async () => {
    const { controller, authService } = setup();
    authService.register.resolves({ user, token: 'jwt' });
    const body = { name: 'Ada', email: 'ada@example.com', password: 'notes4ever' };
    const req = mockRequest({ method: 'POST', body });
    const res = mockResponse();
    const next = mockNext();

    controller.register(req, res, next);
    await flush();

    expect(authService.register).to.have.been.calledOnceWithExactly(body);
    expect(res.cookie).to.have.been.calledOnceWith(AUTH_COOKIE_NAME, 'jwt');
    expect(res.status).to.have.been.calledOnceWithExactly(201);
    expect(res.json).to.have.been.calledOnceWithExactly({ success: true, data: { user } });
    expect(req.log.info).to.have.been.calledOnceWithExactly(
      { userId: user.id, action: 'register' },
      'user.registered',
    );
    expect(next).to.not.have.been.called;
  });

  it('login: 200 with the user, sets the cookie and logs user.logged_in', async () => {
    const { controller, authService } = setup();
    authService.login.resolves({ user, token: 'jwt' });
    const req = mockRequest({ method: 'POST', body: { email: 'a@b.co', password: 'pw' } });
    const res = mockResponse();

    controller.login(req, res, mockNext());
    await flush();

    expect(res.cookie).to.have.been.calledOnceWith(AUTH_COOKIE_NAME, 'jwt');
    expect(res.json).to.have.been.calledOnceWithExactly({ success: true, data: { user } });
    expect(req.log.info).to.have.been.calledWith(
      { userId: user.id, action: 'login' },
      'user.logged_in',
    );
  });

  it('login failure: logs only the email domain, sets no cookie and passes the 401 on', async () => {
    const { controller, authService } = setup();
    const failure = new UnauthorizedError('Invalid email or password', 'INVALID_CREDENTIALS');
    authService.login.rejects(failure);
    const req = mockRequest({ method: 'POST', body: { email: 'ada@example.com', password: 'pw' } });
    const res = mockResponse();
    const next = mockNext();

    controller.login(req, res, next);
    await flush();

    expect(next).to.have.been.calledOnceWithExactly(failure);
    expect(res.cookie).to.not.have.been.called;
    expect(req.log.warn).to.have.been.calledOnceWithExactly(
      { emailDomain: 'example.com', action: 'login_failed' },
      'user.login_failed',
    );
    expect(JSON.stringify(req.log.warn.firstCall.args)).to.not.include('ada@');
  });

  it('login: other errors are passed on without a login_failed log', async () => {
    const { controller, authService } = setup();
    authService.login.rejects(new Error('db down'));
    const req = mockRequest({ method: 'POST', body: { email: 'a@b.co', password: 'pw' } });
    const next = mockNext();

    controller.login(req, mockResponse(), next);
    await flush();

    expect(next).to.have.been.calledOnce;
    expect(req.log.warn).to.not.have.been.called;
  });

  it('logout: clears the cookie, logs user.logged_out and responds with null data', () => {
    const { controller } = setup();
    const req = mockRequest({ method: 'POST', user: { id: 'u1', name: 'Ada', email: 'a@b.co' } });
    const res = mockResponse();

    void controller.logout(req, res, mockNext());

    expect(res.clearCookie).to.have.been.calledOnceWith(AUTH_COOKIE_NAME);
    expect(req.log.info).to.have.been.calledOnceWithExactly(
      { userId: 'u1', action: 'logout' },
      'user.logged_out',
    );
    expect(res.json).to.have.been.calledOnceWithExactly({ success: true, data: null });
  });

  it('me: returns the current user', async () => {
    const { controller, authService } = setup();
    authService.getCurrentUser.resolves(user);
    const req = mockRequest({ user: { id: user.id, name: user.name, email: user.email } });
    const res = mockResponse();

    controller.me(req, res, mockNext());
    await flush();

    expect(authService.getCurrentUser).to.have.been.calledOnceWithExactly(user.id);
    expect(res.json).to.have.been.calledOnceWithExactly({ success: true, data: { user } });
  });

  it('verifyEmail: works without a session and logs only the user id', async () => {
    const { controller, verification } = setup();
    verification.verify.resolves('u1');
    const req = mockRequest({ query: { token: 'secret-token' } });
    const res = mockResponse();

    controller.verifyEmail(req, res, mockNext());
    await flush();

    expect(verification.verify).to.have.been.calledOnceWithExactly('secret-token');
    expect(req.log.info).to.have.been.calledOnceWithExactly(
      { userId: 'u1', action: 'verify_email' },
      'user.email_verified',
    );
    expect(res.json).to.have.been.calledOnceWithExactly({ success: true, data: null });
  });

  it('resendVerification: for the logged-in user', async () => {
    const { controller, verification } = setup();
    const req = mockRequest({ user: { id: 'u1', name: 'Ada', email: 'a@b.co' } });
    const res = mockResponse();

    controller.resendVerification(req, res, mockNext());
    await flush();

    expect(verification.resend).to.have.been.calledOnceWithExactly('u1');
    expect(req.log.info).to.have.been.calledOnceWithExactly(
      { userId: 'u1', action: 'resend_verification' },
      'user.verification_resent',
    );
    expect(res.json).to.have.been.calledOnceWithExactly({ success: true, data: null });
  });

  it('forgotPassword: logs only the email domain', async () => {
    const { controller, passwordReset } = setup();
    const req = mockRequest({ method: 'POST', body: { email: 'ada@example.com' } });
    const res = mockResponse();

    controller.forgotPassword(req, res, mockNext());
    await flush();

    expect(passwordReset.requestReset).to.have.been.calledOnceWithExactly('ada@example.com');
    expect(req.log.info).to.have.been.calledOnceWithExactly(
      { emailDomain: 'example.com', action: 'forgot_password' },
      'user.password_reset_requested',
    );
    expect(res.json).to.have.been.calledOnceWithExactly({ success: true, data: null });
  });

  it('resetPassword: logs user.password_reset and starts no session', async () => {
    const { controller, passwordReset } = setup();
    passwordReset.reset.resolves('u1');
    const body = { token: 'secret-token', password: 'notes4ever' };
    const req = mockRequest({ method: 'POST', body });
    const res = mockResponse();

    controller.resetPassword(req, res, mockNext());
    await flush();

    expect(passwordReset.reset).to.have.been.calledOnceWithExactly(body);
    expect(req.log.info).to.have.been.calledOnceWithExactly(
      { userId: 'u1', action: 'reset_password' },
      'user.password_reset',
    );
    expect(res.cookie).to.not.have.been.called;
    expect(res.json).to.have.been.calledOnceWithExactly({ success: true, data: null });
  });

  it('me without requireAuth is a server-side wiring error (500), not a client error', async () => {
    const { controller } = setup();
    const next = mockNext();

    controller.me(mockRequest(), mockResponse(), next);
    await flush();

    const err = next.firstCall.args[0] as AppError;
    expect(err).to.be.instanceOf(AppError);
    expect(err.statusCode).to.equal(500);
  });
});
