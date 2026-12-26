import { expect } from 'chai';
import type { RequestHandler } from 'express';
import sinon from 'sinon';
import { createUserController } from '../../../src/controllers/user.controller';
import { toPublicUser } from '../../../src/types/user';
import { BadRequestError } from '../../../src/utils/AppError';
import { AUTH_COOKIE_NAME } from '../../../src/utils/cookies';
import { buildUserRecord } from '../../helpers/factories';
import { mockNext, mockRequest, mockResponse } from '../../helpers/mockReqRes';

const user = toPublicUser(buildUserRecord());

function setup(): {
  controller: ReturnType<typeof createUserController>;
  userService: Record<
    | 'getProfile'
    | 'updateProfile'
    | 'updatePreferences'
    | 'getStats'
    | 'changePassword'
    | 'deleteAccount',
    sinon.SinonStub
  >;
} {
  const userService = {
    getProfile: sinon.stub().resolves(user),
    updateProfile: sinon.stub().resolves(user),
    updatePreferences: sinon.stub().resolves(user),
    getStats: sinon.stub(),
    changePassword: sinon.stub(),
    deleteAccount: sinon.stub(),
  };
  const cookie = { secure: false, maxAgeMs: 60_000 };
  return { controller: createUserController({ userService, cookie }), userService };
}

async function call(
  handler: RequestHandler,
  body?: unknown,
): Promise<{
  req: ReturnType<typeof mockRequest>;
  res: ReturnType<typeof mockResponse>;
  next: ReturnType<typeof mockNext>;
}> {
  const req = mockRequest({ body, user: { id: user.id, name: user.name, email: user.email } });
  const res = mockResponse();
  const next = mockNext();
  void handler(req, res, next);
  await new Promise((resolve) => setImmediate(resolve));
  return { req, res, next };
}

describe('user controller', () => {
  it('getProfile responds with the user', async () => {
    const { controller, userService } = setup();
    const { req, res } = await call(controller.getProfile);
    expect(userService.getProfile).to.have.been.calledOnceWithExactly(user.id);
    expect(res.json).to.have.been.calledOnceWithExactly({ success: true, data: { user } });
    expect(req.log.info).to.have.been.calledWith(sinon.match.object, 'user.profile_viewed');
  });

  it('updateProfile responds with the updated user and logs no name', async () => {
    const { controller, userService } = setup();
    const { req, res } = await call(controller.updateProfile, { name: 'Grace' });
    expect(userService.updateProfile).to.have.been.calledOnceWithExactly(user.id, {
      name: 'Grace',
    });
    expect(res.json).to.have.been.calledOnceWithExactly({ success: true, data: { user } });
    expect(req.log.info).to.have.been.calledOnceWithExactly(
      { userId: user.id, action: 'update_profile' },
      'user.profile_updated',
    );
  });

  it('updatePreferences responds with the updated user', async () => {
    const { controller, userService } = setup();
    const { req, res } = await call(controller.updatePreferences, { theme: 'dark' });
    expect(userService.updatePreferences).to.have.been.calledOnceWithExactly(user.id, {
      theme: 'dark',
    });
    expect(res.json).to.have.been.calledOnceWithExactly({ success: true, data: { user } });
    expect(req.log.info).to.have.been.calledOnceWithExactly(
      { userId: user.id, action: 'update_preferences' },
      'user.preferences_updated',
    );
  });

  it('getStats responds with the counts', async () => {
    const { controller, userService } = setup();
    const stats = { total: 1 };
    userService.getStats.resolves(stats);
    const { req, res } = await call(controller.getStats);
    expect(res.json).to.have.been.calledOnceWithExactly({ success: true, data: { stats } });
    expect(req.log.info).to.have.been.calledWith(sinon.match.object, 'user.stats_viewed');
  });

  it('changePassword sets a fresh cookie and logs without the passwords', async () => {
    const { controller, userService } = setup();
    userService.changePassword.resolves({ user, token: 'new-jwt' });
    const body = { currentPassword: 'old-pass1', newPassword: 'new-pass1' };
    const { req, res } = await call(controller.changePassword, body);

    expect(userService.changePassword).to.have.been.calledOnceWithExactly(user.id, body);
    expect(res.cookie).to.have.been.calledOnceWith(AUTH_COOKIE_NAME, 'new-jwt');
    expect(req.log.info).to.have.been.calledOnceWithExactly(
      { userId: user.id, action: 'change_password' },
      'user.password_changed',
    );
  });

  it('deleteAccount clears the cookie and logs how many notes went with it', async () => {
    const { controller, userService } = setup();
    userService.deleteAccount.resolves(4);
    const { req, res } = await call(controller.deleteAccount, { password: 'pw' });

    expect(res.clearCookie).to.have.been.calledOnceWith(AUTH_COOKIE_NAME);
    expect(res.json).to.have.been.calledOnceWithExactly({ success: true, data: null });
    expect(req.log.info).to.have.been.calledOnceWithExactly(
      { userId: user.id, deletedNotes: 4, action: 'delete_account' },
      'user.deleted',
    );
  });

  it('logs a wrong password as a warning and keeps the cookie', async () => {
    const { controller, userService } = setup();
    const failure = new BadRequestError('The password is incorrect', 'INVALID_PASSWORD');
    userService.deleteAccount.rejects(failure);
    const { req, res, next } = await call(controller.deleteAccount, { password: 'pw' });

    expect(next).to.have.been.calledOnceWithExactly(failure);
    expect(res.clearCookie).to.not.have.been.called;
    expect(req.log.warn).to.have.been.calledOnceWithExactly(
      { userId: user.id, action: 'delete_account' },
      'user.password_check_failed',
    );
  });

  it('passes other errors on without that warning', async () => {
    const { controller, userService } = setup();
    userService.changePassword.rejects(new Error('db down'));
    const { req, next } = await call(controller.changePassword, {});
    expect(next).to.have.been.calledOnce;
    expect(req.log.warn).to.not.have.been.called;
  });
});
