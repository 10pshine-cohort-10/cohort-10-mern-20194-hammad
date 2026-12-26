import { expect } from 'chai';
import sinon from 'sinon';
import { createMailer, type MailConfig } from '../../../src/config/mailer';
import {
  createEmailVerificationService,
  RESEND_INTERVAL_MS,
  VERIFY_TOKEN_TTL_MS,
} from '../../../src/services/emailVerification.service';
import type { EmailContent } from '../../../src/utils/emailTemplates';
import { verifyEmailTemplate } from '../../../src/utils/emailTemplates';
import { generateToken, hashToken, TOKEN_PATTERN, tokenMatches } from '../../../src/utils/tokens';
import { buildUserRecord } from '../../helpers/factories';
import { mockLogger } from '../../helpers/mockReqRes';

const NOW = new Date('2027-01-05T10:00:00.000Z');
const user = buildUserRecord({ name: 'Ada' });

const tokenRecord = (overrides: object = {}): object => ({
  id: 't1',
  userId: user.id,
  tokenHash: 'hash',
  expiresAt: new Date(NOW.getTime() + 1000),
  usedAt: null,
  createdAt: NOW,
  ...overrides,
});

describe('tokens', () => {
  it('are random, and only match their own hash', () => {
    const [a, b] = [generateToken(), generateToken()];
    expect(a).to.match(TOKEN_PATTERN).and.not.equal(b);
    expect(hashToken(a)).to.match(/^[0-9a-f]{64}$/);
    expect(tokenMatches(a, hashToken(a))).to.equal(true);
    expect(tokenMatches(b, hashToken(a))).to.equal(false);
    expect(tokenMatches(a, 'short')).to.equal(false);
  });
});

describe('verifyEmailTemplate', () => {
  it('has the link in both versions, and escapes the name in the HTML', () => {
    const link = 'http://localhost:5173/verify-email?token=abc';
    const email = verifyEmailTemplate({ name: '<b>Ada</b>', link });
    expect(email.text).to.include(link);
    expect(email.html).to.include(`href="${link}"`).and.include('&lt;b&gt;Ada');
    expect(email.html).to.not.include('<b>Ada');
  });
});

describe('mailer', () => {
  const config: MailConfig = {
    SMTP_HOST: undefined,
    SMTP_PORT: 1025,
    SMTP_SECURE: false,
    SMTP_USER: undefined,
    SMTP_PASS: undefined,
    MAIL_FROM: 'Inkwell <no-reply@inkwell.local>',
  };
  const content: EmailContent = { template: 'verify_email', subject: 's', text: 't', html: 'h' };

  it('without SMTP, sends nothing and logs only the template', async () => {
    const log = mockLogger();
    const mailer = createMailer(config, log);
    expect(mailer.enabled).to.equal(false);
    await mailer.send('ada@example.test', content);
    expect(log.warn.args).to.deep.equal([[{ template: 'verify_email' }, 'email.skipped']]);
  });

  it('is on with an SMTP host', () => {
    const auth = { SMTP_USER: 'u', SMTP_PASS: 'p' };
    expect(createMailer({ ...config, SMTP_HOST: 'x' }, mockLogger()).enabled).to.equal(true);
    expect(createMailer({ ...config, ...auth, SMTP_HOST: 'x' }, mockLogger()).enabled).to.equal(
      true,
    );
  });

  it('sends from MAIL_FROM', async () => {
    const log = mockLogger();
    const sendMail = sinon.stub().resolves();
    await createMailer(config, log, { sendMail }).send('ada@example.test', content);
    expect(sendMail).to.have.been.calledOnceWithExactly({
      from: config.MAIL_FROM,
      to: 'ada@example.test',
      subject: 's',
      text: 't',
      html: 'h',
    });
    expect(log.info.args).to.deep.equal([[{ template: 'verify_email' }, 'email.sent']]);
  });

  it('answers 502 when sending fails, without logging the recipient', async () => {
    const log = mockLogger();
    const err = Object.assign(new Error('550 <ada@example.test> unknown'), {
      code: 'EENVELOPE',
      responseCode: 550,
    });
    const sendMail = sinon.stub().rejects(err);
    await expect(
      createMailer(config, log, { sendMail }).send('ada@example.test', content),
    ).to.eventually.be.rejected.and.include({ statusCode: 502, code: 'EMAIL_NOT_SENT' });
    expect(log.error.args).to.deep.equal([
      [{ template: 'verify_email', code: 'EENVELOPE', responseCode: 550 }, 'email.failed'],
    ]);
  });
});

describe('email verification service', () => {
  function setup(enabled = true): {
    service: ReturnType<typeof createEmailVerificationService>;
    users: { findById: sinon.SinonStub; updateById: sinon.SinonStub };
    authTokens: Record<
      | 'replaceForUser'
      | 'findByHash'
      | 'findLatestForUser'
      | 'markUsed'
      | 'deleteById'
      | 'deleteUnused',
      sinon.SinonStub
    >;
    send: sinon.SinonStub;
    emitToUser: sinon.SinonStub;
  } {
    const users = {
      findById: sinon.stub().resolves(user),
      updateById: sinon.stub().resolves({ ...user, isVerified: true }),
    };
    const authTokens = {
      replaceForUser: sinon.stub().resolves(tokenRecord()),
      findByHash: sinon.stub().resolves(null),
      findLatestForUser: sinon.stub().resolves(null),
      markUsed: sinon.stub().resolves(true),
      deleteById: sinon.stub().resolves(),
      deleteUnused: sinon.stub().resolves(),
    };
    const send = sinon.stub().resolves();
    const emitToUser = sinon.stub();
    const service = createEmailVerificationService({
      users,
      authTokens,
      mailer: { enabled, send },
      clientUrl: 'http://localhost:5173',
      realtime: { emitToUser },
    });
    return { service, users, authTokens, send, emitToUser };
  }

  const failure = (promise: Promise<unknown>): Promise<unknown> =>
    promise.then(
      () => expect.fail('expected a rejection'),
      (err: unknown) => err,
    );

  beforeEach(() => {
    sinon.useFakeTimers({ now: NOW, toFake: ['Date'] });
  });

  it('emails a link and stores only the hash of its token, for 24 hours', async () => {
    const { service, authTokens, send } = setup();
    await service.sendFirst(user);

    const [to, content] = send.firstCall.args as [string, EmailContent];
    expect(to).to.equal(user.email);
    const token = /\/verify-email\?token=([\w-]+)/.exec(content.text)?.[1] ?? '';
    expect(token).to.match(TOKEN_PATTERN);
    expect(authTokens.replaceForUser).to.have.been.calledOnceWithExactly(user.id, {
      type: 'verify_email',
      tokenHash: hashToken(token),
      expiresAt: new Date(NOW.getTime() + VERIFY_TOKEN_TTL_MS),
    });
  });

  it('a failed first email drops its token and does not fail the sign-up', async () => {
    const { service, authTokens, send } = setup();
    send.rejects(new Error('smtp down'));
    await service.sendFirst(user);
    expect(authTokens.deleteById).to.have.been.calledOnceWithExactly('t1');
    await expect(service.resend(user.id)).to.be.rejectedWith('smtp down');
  });

  it('resend: at most once a minute', async () => {
    const { service, authTokens, send } = setup();
    const createdAt = new Date(NOW.getTime() - RESEND_INTERVAL_MS + 1000);
    authTokens.findLatestForUser.resolves(tokenRecord({ createdAt }));
    expect(await failure(service.resend(user.id)))
      .to.include({ statusCode: 429, code: 'EMAIL_SENT_RECENTLY' })
      .and.have.property('message')
      .that.includes('in 1 second.');
    expect(send).to.not.have.been.called;

    authTokens.findLatestForUser.resolves(
      tokenRecord({ createdAt: new Date(NOW.getTime() - RESEND_INTERVAL_MS) }),
    );
    await service.resend(user.id);
    expect(send).to.have.been.calledOnce;
  });

  it('resend: refuses a confirmed or deleted user, and a server without email', async () => {
    const { service, users } = setup();
    users.findById.resolves({ ...user, isVerified: true });
    expect(await failure(service.resend(user.id))).to.include({ code: 'EMAIL_ALREADY_VERIFIED' });
    users.findById.resolves(null);
    expect(await failure(service.resend(user.id))).to.include({ code: 'USER_NOT_FOUND' });
    const off = setup(false);
    expect(await failure(off.service.resend(user.id))).to.include({
      statusCode: 503,
      code: 'EMAIL_UNAVAILABLE',
    });
  });

  it('verify: confirms the address once and tells the other tabs', async () => {
    const { service, users, authTokens, emitToUser } = setup();
    const token = generateToken();
    authTokens.findByHash.resolves(tokenRecord({ tokenHash: hashToken(token) }));

    expect(await service.verify(token)).to.equal(user.id);

    expect(authTokens.findByHash).to.have.been.calledOnceWithExactly(
      'verify_email',
      hashToken(token),
    );
    expect(authTokens.markUsed).to.have.been.calledOnceWithExactly('t1', NOW);
    expect(users.updateById).to.have.been.calledOnceWithExactly(user.id, { isVerified: true });
    expect(emitToUser).to.have.been.calledOnceWithExactly(user.id, 'user:verified', {});
  });

  it('verify: refuses unknown, malformed, used, expired and orphaned tokens', async () => {
    const { service, users, authTokens, emitToUser } = setup();
    const token = generateToken();
    const tokenHash = hashToken(token);
    const code = async (): Promise<unknown> =>
      ((await failure(service.verify(token))) as { code: string }).code;

    expect(await failure(service.verify('nonsense'))).to.include({ code: 'TOKEN_INVALID' });
    expect(authTokens.findByHash).to.not.have.been.called;
    expect(await code()).to.equal('TOKEN_INVALID');
    authTokens.findByHash.resolves(tokenRecord({ tokenHash, usedAt: NOW }));
    expect(await code()).to.equal('TOKEN_USED');
    authTokens.findByHash.resolves(tokenRecord({ tokenHash, expiresAt: NOW }));
    expect(await code()).to.equal('TOKEN_EXPIRED');
    expect(users.updateById).to.not.have.been.called;

    authTokens.findByHash.resolves(tokenRecord({ tokenHash }));
    users.updateById.resolves(null);
    expect(await code()).to.equal('TOKEN_INVALID');
    authTokens.markUsed.resolves(false);
    expect(await code()).to.equal('TOKEN_USED');
    expect(emitToUser).to.not.have.been.called;
  });
});
