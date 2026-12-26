import { expect } from 'chai';
import sinon from 'sinon';
import { createUserService } from '../../../src/services/user.service';
import { BadRequestError, UnauthorizedError } from '../../../src/utils/AppError';
import { buildUserRecord } from '../../helpers/factories';

const user = buildUserRecord({ tokenVersion: 3 });

function setup(): {
  service: ReturnType<typeof createUserService>;
  users: Record<
    | 'findById'
    | 'findByIdWithPassword'
    | 'updateById'
    | 'updatePreferences'
    | 'changePassword'
    | 'deleteById',
    sinon.SinonStub
  >;
  notes: { getStatsForUser: sinon.SinonStub; deleteAllByUser: sinon.SinonStub };
  labels: { countByUser: sinon.SinonStub; deleteAllByUser: sinon.SinonStub };
  authTokens: { deleteAllByUser: sinon.SinonStub; deleteUnused: sinon.SinonStub };
  passwords: { hash: sinon.SinonStub; compare: sinon.SinonStub };
  tokens: { sign: sinon.SinonStub };
} {
  const users = {
    findById: sinon.stub().resolves(user),
    findByIdWithPassword: sinon.stub().resolves({ ...user, passwordHash: 'old-hash' }),
    updateById: sinon.stub().resolves(user),
    updatePreferences: sinon.stub().resolves(user),
    changePassword: sinon.stub().resolves({ ...user, tokenVersion: 4 }),
    deleteById: sinon.stub().resolves(true),
  };
  const notes = {
    getStatsForUser: sinon.stub(),
    deleteAllByUser: sinon.stub().resolves({ count: 5, files: [] }),
  };
  const labels = {
    countByUser: sinon.stub().resolves(0),
    deleteAllByUser: sinon.stub().resolves(2),
  };
  const authTokens = {
    deleteAllByUser: sinon.stub().resolves(1),
    deleteUnused: sinon.stub().resolves(),
  };
  const passwords = {
    hash: sinon.stub().resolves('new-hash'),
    compare: sinon.stub().resolves(true),
  };
  const tokens = { sign: sinon.stub().returns('new-jwt') };
  const service = createUserService({ users, notes, labels, authTokens, passwords, tokens });
  return { service, users, notes, labels, authTokens, passwords, tokens };
}

describe('user service', () => {
  it('getProfile returns the public user, without the tokenVersion', async () => {
    const { service } = setup();
    const profile = await service.getProfile(user.id);
    expect(profile.email).to.equal(user.email);
    expect(profile).to.not.have.property('tokenVersion');
  });

  it('updateProfile saves only the name', async () => {
    const { service, users } = setup();
    const input = { name: 'Grace', email: 'sneaky@example.test' };
    await service.updateProfile(user.id, input);
    expect(users.updateById).to.have.been.calledOnceWithExactly(user.id, { name: 'Grace' });
  });

  it('updatePreferences saves the preferences and returns the public user', async () => {
    const { service, users } = setup();
    const updated = await service.updatePreferences(user.id, { viewMode: 'list' });
    expect(users.updatePreferences).to.have.been.calledOnceWithExactly(user.id, {
      theme: undefined,
      viewMode: 'list',
    });
    expect(updated).to.not.have.property('tokenVersion');
  });

  it('getStats combines that user’s note counts with how many labels they have', async () => {
    const { service, notes, labels } = setup();
    notes.getStatsForUser.resolves({ total: 2, pinned: 1 });
    labels.countByUser.resolves(3);
    expect(await service.getStats(user.id)).to.deep.equal({ total: 2, pinned: 1, labels: 3 });
    expect(notes.getStatsForUser).to.have.been.calledOnceWithExactly(user.id);
    expect(labels.countByUser).to.have.been.calledOnceWithExactly(user.id);
  });

  it('changePassword stores the new hash and signs a token with the new version', async () => {
    const { service, users, authTokens, passwords, tokens } = setup();

    const result = await service.changePassword(user.id, {
      currentPassword: 'old-pass1',
      newPassword: 'new-pass1',
    });

    expect(passwords.compare).to.have.been.calledOnceWithExactly('old-pass1', 'old-hash');
    expect(passwords.hash).to.have.been.calledOnceWithExactly('new-pass1');
    expect(users.changePassword).to.have.been.calledOnceWithExactly(user.id, 'new-hash');
    expect(authTokens.deleteUnused).to.have.been.calledOnceWithExactly(user.id, 'reset_password');
    expect(tokens.sign).to.have.been.calledOnceWithExactly({ sub: user.id, tv: 4 });
    expect(result.token).to.equal('new-jwt');
  });

  it('a wrong password is a 400 on the right field, and changes nothing', async () => {
    const { service, users, notes, passwords } = setup();
    passwords.compare.resolves(false);

    const changing: unknown = await service
      .changePassword(user.id, { currentPassword: 'nope', newPassword: 'new-pass1' })
      .catch((e: unknown) => e);
    const deleting: unknown = await service
      .deleteAccount(user.id, { password: 'nope' })
      .catch((e: unknown) => e);

    expect(changing).to.be.instanceOf(BadRequestError);
    expect(changing).to.have.nested.property('details[0].field', 'currentPassword');
    expect(deleting).to.include({ statusCode: 400, code: 'INVALID_PASSWORD' });
    expect(deleting).to.have.nested.property('details[0].field', 'password');
    expect(users.changePassword).to.not.have.been.called;
    expect(users.deleteById).to.not.have.been.called;
    expect(notes.deleteAllByUser).to.not.have.been.called;
  });

  it('deleteAccount deletes the notes, labels and email tokens first, then the user', async () => {
    const { service, users, notes, labels, authTokens } = setup();

    expect(await service.deleteAccount(user.id, { password: 'old-pass1' })).to.equal(5);

    expect(notes.deleteAllByUser).to.have.been.calledOnceWithExactly(user.id);
    expect(labels.deleteAllByUser).to.have.been.calledOnceWithExactly(user.id);
    expect(users.deleteById).to.have.been.calledOnceWithExactly(user.id);
    expect(notes.deleteAllByUser).to.have.been.calledBefore(users.deleteById);
    expect(labels.deleteAllByUser).to.have.been.calledBefore(users.deleteById);
    expect(authTokens.deleteAllByUser).to.have.been.calledOnceWithExactly(user.id);
    expect(authTokens.deleteAllByUser).to.have.been.calledBefore(users.deleteById);
  });

  it('keeps the account when deleting its notes fails', async () => {
    const { service, users, notes } = setup();
    notes.deleteAllByUser.rejects(new Error('db down'));
    await expect(service.deleteAccount(user.id, { password: 'x' })).to.be.rejectedWith('db down');
    expect(users.deleteById).to.not.have.been.called;
  });

  it('every method answers 401 when the account is gone', async () => {
    const { service, users } = setup();
    users.findById.resolves(null);
    users.updateById.resolves(null);
    users.updatePreferences.resolves(null);
    await expect(service.getProfile(user.id)).to.be.rejectedWith(UnauthorizedError);
    await expect(service.updateProfile(user.id, { name: 'Al' })).to.be.rejectedWith(
      UnauthorizedError,
    );

    await expect(service.updatePreferences(user.id, { theme: 'dark' })).to.be.rejectedWith(
      UnauthorizedError,
    );

    const change = { currentPassword: 'a', newPassword: 'new-pass1' };
    users.changePassword.resolves(null);
    await expect(service.changePassword(user.id, change)).to.be.rejectedWith(UnauthorizedError);
    users.findByIdWithPassword.resolves(null);
    await expect(service.changePassword(user.id, change)).to.be.rejectedWith(UnauthorizedError);
  });
});
