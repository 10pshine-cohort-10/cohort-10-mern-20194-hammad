import { expect } from 'chai';
import request from 'supertest';
import { createApp } from '../../src/app';
import { createContainer } from '../../src/container';
import { AuthToken } from '../../src/models/authToken.model';
import type { ApiErrorBody, ApiSuccess } from '../../src/types/api';
import type { PublicUser } from '../../src/types/user';
import type { EmailContent } from '../../src/utils/emailTemplates';
import { generateToken, hashToken } from '../../src/utils/tokens';
import { buildRegisterInput } from '../helpers/factories';
import { useMemoryDb } from '../helpers/memoryDb';

type Agent = ReturnType<typeof request.agent>;

describe('Email verification API (integration)', () => {
  let inbox: { to: string; content: EmailContent }[] = [];
  let arrived: () => void = () => undefined;
  const app = createApp(
    createContainer({
      mailer: {
        enabled: true,
        send: (to, content) => {
          inbox.push({ to, content });
          arrived();
          return Promise.resolve();
        },
      },
    }),
  );

  useMemoryDb();
  before(() => AuthToken.init());
  beforeEach(() => {
    inbox = [];
  });

  /** Signs up and waits for the email, which is sent in the background. */
  async function signUp(): Promise<{ agent: Agent; password: string; token: string }> {
    const agent = request.agent(app);
    const input = buildRegisterInput();
    const email = new Promise<void>((resolve) => (arrived = resolve));
    await agent.post('/api/auth/register').send(input).expect(201);
    await email;
    expect(inbox[0]?.to).to.equal(input.email);
    return { agent, password: input.password, token: lastToken() };
  }

  const lastToken = (): string =>
    /token=([\w-]+)/.exec(inbox.at(-1)?.content.text ?? '')?.[1] ?? 'none';
  const verify = (token: string): request.Test =>
    request(app).get('/api/auth/verify-email').query({ token });
  const codeOf = (res: request.Response): string => (res.body as ApiErrorBody).error.code;
  const isVerified = async (agent: Agent): Promise<boolean> =>
    ((await agent.get('/api/auth/me').expect(200)).body as ApiSuccess<{ user: PublicUser }>).data
      .user.isVerified;

  it('sign up -> link -> confirmed, without needing the session; the link works once', async () => {
    const { agent, token } = await signUp();
    expect(await isVerified(agent)).to.equal(false);
    const stored = await AuthToken.findOne().lean();
    expect(stored?.tokenHash).to.equal(hashToken(token));
    expect(JSON.stringify(stored)).to.not.include(token);

    const res = await verify(token).expect(200);
    expect(res.headers['cache-control']).to.equal('no-store');
    expect(await isVerified(agent)).to.equal(true);

    expect(codeOf(await verify(token).expect(400))).to.equal('TOKEN_USED');
    expect(codeOf(await agent.post('/api/auth/resend-verification').expect(409))).to.equal(
      'EMAIL_ALREADY_VERIFIED',
    );
  });

  it('only one of two requests at once can use a link', async () => {
    const { token } = await signUp();
    const statuses = (await Promise.all([verify(token), verify(token)])).map((res) => res.status);
    expect(statuses.sort()).to.deep.equal([200, 400]);
  });

  it('refuses missing, unknown and expired tokens', async () => {
    const { agent, token } = await signUp();
    await request(app).get('/api/auth/verify-email').expect(400);
    expect(codeOf(await verify('x').expect(400))).to.equal('TOKEN_INVALID');
    expect(codeOf(await verify(generateToken()).expect(400))).to.equal('TOKEN_INVALID');
    await AuthToken.updateOne({}, { expiresAt: new Date(Date.now() - 1000) });
    // MongoDB may already have removed it.
    expect(codeOf(await verify(token).expect(400))).to.be.oneOf(['TOKEN_EXPIRED', 'TOKEN_INVALID']);
    expect(await isVerified(agent)).to.equal(false);
  });

  it('resend: needs a session, waits a minute, and replaces the old link', async () => {
    await request(app).post('/api/auth/resend-verification').expect(401);
    const { agent, token } = await signUp();
    expect(codeOf(await agent.post('/api/auth/resend-verification').expect(429))).to.equal(
      'EMAIL_SENT_RECENTLY',
    );

    await AuthToken.collection.updateOne({}, { $set: { createdAt: new Date(0) } });
    await agent.post('/api/auth/resend-verification').expect(200);
    expect(inbox).to.have.length(2);
    await verify(token).expect(400);
    await verify(lastToken()).expect(200);
  });

  it('deleting the account deletes its tokens', async () => {
    const { agent, password } = await signUp();
    await agent.delete('/api/users/me').send({ password }).expect(200);
    expect(await AuthToken.countDocuments()).to.equal(0);
  });
});
