import { expect } from 'chai';
import sinon from 'sinon';
import type { UserRepository } from '../../../src/repositories/user.repository';
import { createAuthService, INVALID_CREDENTIALS_MESSAGE } from '../../../src/services/auth.service';
import { ConflictError, UnauthorizedError } from '../../../src/utils/AppError';
import { buildRegisterInput, buildUserRecord } from '../../helpers/factories';

function setup(): {
  service: ReturnType<typeof createAuthService>;
  users: Record<keyof UserRepository, sinon.SinonStub>;
  passwords: { hash: sinon.SinonStub; compare: sinon.SinonStub };
  tokens: { sign: sinon.SinonStub; verify: sinon.SinonStub };
  verification: { sendFirst: sinon.SinonStub };
} {
  const users = {
    create: sinon.stub(),
    findByEmail: sinon.stub().resolves(null),
    findById: sinon.stub().resolves(null),
    findByIdWithPassword: sinon.stub().resolves(null),
    updateById: sinon.stub(),
    updatePreferences: sinon.stub(),
    incrementTokenVersion: sinon.stub(),
    setPasswordHash: sinon.stub(),
    changePassword: sinon.stub(),
    deleteById: sinon.stub(),
  };
  const passwords = {
    hash: sinon.stub().callsFake((pw: string) => Promise.resolve(`hashed:${pw}`)),
    compare: sinon.stub().resolves(false),
  };
  const tokens = { sign: sinon.stub().returns('signed-jwt'), verify: sinon.stub() };
  // Never settles: signing up must not wait for the email.
  const verification = { sendFirst: sinon.stub().returns(new Promise(() => undefined)) };
  const service = createAuthService({ users, passwords, tokens, verification });
  return { service, users, passwords, tokens, verification };
}

describe('auth service', () => {
  describe('register', () => {
    it('hashes the password, creates the user, sends the email and returns a token', async () => {
      const { service, users, tokens, verification } = setup();
      const input = buildRegisterInput();
      const record = buildUserRecord({ name: input.name, email: input.email, tokenVersion: 0 });
      users.create.resolves(record);

      const result = await service.register(input);

      expect(users.create).to.have.been.calledOnceWithExactly({
        name: input.name,
        email: input.email,
        passwordHash: `hashed:${input.password}`,
      });
      expect(tokens.sign).to.have.been.calledOnceWithExactly({ sub: record.id, tv: 0 });
      expect(verification.sendFirst).to.have.been.calledOnceWithExactly(record);
      expect(result.token).to.equal('signed-jwt');
      expect(result.user.id).to.equal(record.id);
      expect(result.user).to.not.have.property('tokenVersion');
    });

    it('throws 409 EMAIL_TAKEN when the email is registered, without creating', async () => {
      const { service, users, verification } = setup();
      users.findByEmail.resolves({ ...buildUserRecord(), passwordHash: 'h' });

      await expect(service.register(buildRegisterInput()))
        .to.be.rejectedWith(ConflictError)
        .and.eventually.have.property('code', 'EMAIL_TAKEN');
      expect(users.create).to.not.have.been.called;
      expect(verification.sendFirst).to.not.have.been.called;
    });
  });

  describe('login', () => {
    it('returns the user and a token carrying the current tokenVersion', async () => {
      const { service, users, passwords, tokens } = setup();
      const record = buildUserRecord({ tokenVersion: 4 });
      users.findByEmail.resolves({ ...record, passwordHash: 'stored-hash' });
      passwords.compare.resolves(true);

      const result = await service.login({ email: record.email, password: 'notes4ever' });

      expect(passwords.compare).to.have.been.calledOnceWithExactly('notes4ever', 'stored-hash');
      expect(tokens.sign).to.have.been.calledOnceWithExactly({ sub: record.id, tv: 4 });
      expect(result.user).to.not.have.property('passwordHash');
      expect(result.user).to.not.have.property('tokenVersion');
    });

    it('rejects a wrong password with the generic message', async () => {
      const { service, users } = setup();
      users.findByEmail.resolves({ ...buildUserRecord(), passwordHash: 'stored-hash' });

      await expect(service.login({ email: 'a@b.co', password: 'wrong' }))
        .to.be.rejectedWith(UnauthorizedError, INVALID_CREDENTIALS_MESSAGE)
        .and.eventually.have.property('code', 'INVALID_CREDENTIALS');
    });

    it('rejects an unknown email the same way, still comparing a hash (equal timing)', async () => {
      const { service, passwords, tokens } = setup();

      await expect(service.login({ email: 'nobody@b.co', password: 'pw' })).to.be.rejectedWith(
        UnauthorizedError,
        INVALID_CREDENTIALS_MESSAGE,
      );
      expect(passwords.compare).to.have.been.calledOnce;
      expect(tokens.sign).to.not.have.been.called;
    });
  });

  describe('getCurrentUser', () => {
    it('returns the public user', async () => {
      const { service, users } = setup();
      const record = buildUserRecord();
      users.findById.resolves(record);

      const user = await service.getCurrentUser(record.id);

      expect(user.id).to.equal(record.id);
      expect(user).to.not.have.property('tokenVersion');
    });

    it('throws 401 USER_NOT_FOUND when the account no longer exists', async () => {
      const { service } = setup();
      await expect(service.getCurrentUser('gone'))
        .to.be.rejectedWith(UnauthorizedError)
        .and.eventually.have.property('code', 'USER_NOT_FOUND');
    });
  });
});
