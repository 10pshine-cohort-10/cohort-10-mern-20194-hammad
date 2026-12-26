import { expect } from 'chai';
import sinon from 'sinon';
import {
  createPasswordResetService,
  RESET_INTERVAL_MS,
  RESET_TOKEN_TTL_MS,
  type PasswordResetService,
} from '../../../src/services/passwordReset.service';
import { AppError } from '../../../src/utils/AppError';
import type { EmailContent } from '../../../src/utils/emailTemplates';
import { generateToken, hashToken, TOKEN_PATTERN } from '../../../src/utils/tokens';
import { buildUserRecord } from '../../helpers/factories';
import { mockLogger } from '../../helpers/mockReqRes';

const NOW = new Date('2027-01-05T10:00:00.000Z');
const user = { ...buildUserRecord({ name: 'Ada' }), passwordHash: 'old-hash' };
const token = generateToken();

const tokenRecord = (overrides: object = {}): object => ({
  id: 't1',
  userId: user.id,
  tokenHash: hashToken(token),
  expiresAt: new Date(NOW.getTime() + 1000),
  usedAt: null,
  createdAt: NOW,
  ...overrides,
});

describe('password reset service', () => {
  function setup(enabled = true): {
    service: PasswordResetService;
    users: Record<'findByEmail' | 'changePassword', sinon.SinonStub>;
    authTokens: Record<
      | 'replaceForUser'
      | 'findByHash'
      | 'findLatestForUser'
      | 'markUsed'
      | 'deleteById'
      | 'deleteUnused',
      sinon.SinonStub
    >;
    hash: sinon.SinonStub;
    send: sinon.SinonStub;
    log: ReturnType<typeof mockLogger>;
    disconnectUser: sinon.SinonStub;
  } {
    const users = {
      findByEmail: sinon.stub().resolves(user),
      changePassword: sinon.stub().resolves(user),
    };
    const authTokens = {
      replaceForUser: sinon.stub().resolves(tokenRecord()),
      findByHash: sinon.stub().resolves(tokenRecord()),
      findLatestForUser: sinon.stub().resolves(null),
      markUsed: sinon.stub().resolves(true),
      deleteById: sinon.stub().resolves(),
      deleteUnused: sinon.stub().resolves(),
    };
    const hash = sinon.stub().resolves('new-hash');
    const send = sinon.stub().resolves();
    const log = mockLogger();
    const disconnectUser = sinon.stub();
    const service = createPasswordResetService({
      users,
      authTokens,
      passwords: { hash },
      mailer: { enabled, send },
      clientUrl: 'http://localhost:5173',
      log,
      realtime: { disconnectUser },
    });
    return { service, users, authTokens, hash, send, log, disconnectUser };
  }

  /** Lets the email that is sent in the background go out. */
  const settle = (): Promise<void> => new Promise((resolve) => setImmediate(resolve));

  const codeOf = async (promise: Promise<unknown>): Promise<string> => {
    try {
      await promise;
    } catch (err) {
      return (err as AppError).code;
    }
    return 'no error';
  };

  beforeEach(() => {
    sinon.useFakeTimers({ now: NOW, toFake: ['Date'] });
  });

  it('emails a link and stores only the hash of its token, for 30 minutes', async () => {
    const { service, authTokens, send } = setup();
    await service.requestReset(user.email);
    await settle();

    const [to, content] = send.firstCall.args as [string, EmailContent];
    expect(to).to.equal(user.email);
    expect(content.template).to.equal('reset_password');
    const sent = /\/reset-password\?token=([\w-]+)/.exec(content.text)?.[1] ?? '';
    expect(sent).to.match(TOKEN_PATTERN);
    expect(authTokens.replaceForUser).to.have.been.calledOnceWithExactly(user.id, {
      type: 'reset_password',
      tokenHash: hashToken(sent),
      expiresAt: new Date(NOW.getTime() + RESET_TOKEN_TTL_MS),
    });
  });

  it('an unknown address resolves the same way, without an email', async () => {
    const { service, users, send } = setup();
    users.findByEmail.resolves(null);
    expect(await service.requestReset('nobody@example.test')).to.equal(undefined);
    await settle();
    expect(send).to.not.have.been.called;
  });

  it('does not wait for the mail server, and hides its failure', async () => {
    const { service, authTokens, send, log } = setup();
    let fail: (err: Error) => void = () => undefined;
    send.returns(new Promise((_resolve, reject) => (fail = reject)));
    await service.requestReset(user.email);
    await settle();
    fail(new AppError('no', 502, 'EMAIL_NOT_SENT'));
    await settle();
    expect(authTokens.deleteById).to.have.been.calledOnceWithExactly('t1');
    expect(log.error).to.not.have.been.called;
  });

  it('logs an unexpected failure in the background', async () => {
    const { service, authTokens, log } = setup();
    const err = new Error('db down');
    authTokens.findLatestForUser.rejects(err);
    await service.requestReset(user.email);
    await settle();
    expect(log.error.args).to.deep.equal([[{ userId: user.id, err }, 'password_reset.failed']]);
  });

  it('sends at most one email a minute, unless the last link was used', async () => {
    const { service, authTokens, send } = setup();
    const request = async (record: object): Promise<number> => {
      send.resetHistory();
      authTokens.findLatestForUser.resolves(record);
      await service.requestReset(user.email);
      await settle();
      return send.callCount;
    };
    const ago = (ms: number): Date => new Date(NOW.getTime() - ms);
    expect(await request(tokenRecord({ createdAt: ago(RESET_INTERVAL_MS - 1) }))).to.equal(0);
    expect(await request(tokenRecord({ createdAt: ago(RESET_INTERVAL_MS) }))).to.equal(1);
    expect(await request(tokenRecord({ usedAt: NOW }))).to.equal(1);
  });

  it('without SMTP, answers 503 for every address', async () => {
    const { service, users } = setup(false);
    expect(await codeOf(service.requestReset(user.email))).to.equal('EMAIL_UNAVAILABLE');
    expect(users.findByEmail).to.not.have.been.called;
  });

  it('reset: sets the password, drops other links and ends the sessions', async () => {
    const { service, users, authTokens, hash, disconnectUser } = setup();
    expect(await service.reset({ token, password: 'new-pass1' })).to.equal(user.id);

    expect(authTokens.findByHash).to.have.been.calledOnceWithExactly(
      'reset_password',
      hashToken(token),
    );
    expect(hash).to.have.been.calledOnceWithExactly('new-pass1');
    expect(authTokens.markUsed).to.have.been.calledOnceWithExactly('t1', NOW);
    expect(authTokens.markUsed).to.have.been.calledAfter(hash);
    expect(users.changePassword).to.have.been.calledOnceWithExactly(user.id, 'new-hash');
    expect(users.changePassword).to.have.been.calledAfter(authTokens.markUsed);
    expect(authTokens.deleteUnused).to.have.been.calledOnceWithExactly(user.id, 'reset_password');
    expect(disconnectUser).to.have.been.calledOnceWithExactly(user.id);
  });

  it('reset: refuses unknown, used, expired and orphaned links', async () => {
    const { service, users, authTokens, hash, disconnectUser } = setup();
    const reset = (value = token): Promise<string> =>
      codeOf(service.reset({ token: value, password: 'new-pass1' }));

    expect(await reset('nonsense')).to.equal('TOKEN_INVALID');
    authTokens.findByHash.resolves(null);
    expect(await reset()).to.equal('TOKEN_INVALID');
    authTokens.findByHash.resolves(tokenRecord({ usedAt: NOW }));
    expect(await reset()).to.equal('TOKEN_USED');
    authTokens.findByHash.resolves(tokenRecord({ expiresAt: NOW }));
    expect(await reset()).to.equal('TOKEN_EXPIRED');
    expect(hash).to.not.have.been.called;

    authTokens.findByHash.resolves(tokenRecord());
    authTokens.markUsed.resolves(false);
    expect(await reset()).to.equal('TOKEN_USED');
    expect(users.changePassword).to.not.have.been.called;

    authTokens.markUsed.resolves(true);
    users.changePassword.resolves(null);
    expect(await reset()).to.equal('TOKEN_INVALID');
    expect(disconnectUser).to.not.have.been.called;
  });
});
