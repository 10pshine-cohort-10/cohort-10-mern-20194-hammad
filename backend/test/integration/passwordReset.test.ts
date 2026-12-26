import { expect } from 'chai';
import request from 'supertest';
import { createApp } from '../../src/app';
import { createContainer } from '../../src/container';
import { AuthToken } from '../../src/models/authToken.model';
import type { ApiErrorBody } from '../../src/types/api';
import type { EmailContent } from '../../src/utils/emailTemplates';
import { generateToken } from '../../src/utils/tokens';
import { buildRegisterInput } from '../helpers/factories';
import { useMemoryDb } from '../helpers/memoryDb';

type Agent = ReturnType<typeof request.agent>;

const NEW_PASSWORD = 'brand-new-pass1';

describe('Password reset API (integration)', () => {
  let resets: { to: string; content: EmailContent }[] = [];
  let arrived: () => void = () => undefined;
  const app = createApp(
    createContainer({
      mailer: {
        enabled: true,
        send: (to, content) => {
          if (content.template === 'reset_password') {
            resets.push({ to, content });
            arrived();
          }
          return Promise.resolve();
        },
      },
    }),
  );

  useMemoryDb();
  before(() => AuthToken.init());
  beforeEach(() => {
    resets = [];
  });

  async function signUp(): Promise<{ agent: Agent; email: string; password: string }> {
    const agent = request.agent(app);
    const { name, email, password } = buildRegisterInput();
    await agent.post('/api/auth/register').send({ name, email, password }).expect(201);
    return { agent, email, password };
  }

  const forgot = (email: string): request.Test =>
    request(app).post('/api/auth/forgot-password').send({ email });
  const reset = (token: string, password = NEW_PASSWORD): request.Test =>
    request(app).post('/api/auth/reset-password').send({ token, password });
  const login = (email: string, password: string): request.Test =>
    request(app).post('/api/auth/login').send({ email, password });
  const errorOf = (res: request.Response): ApiErrorBody['error'] =>
    (res.body as ApiErrorBody).error;

  /** Asks for a link and waits for the email, which is sent in the background. */
  async function getToken(email: string): Promise<string> {
    const mail = new Promise<void>((resolve) => (arrived = resolve));
    await forgot(email).expect(200);
    await mail;
    expect(resets.at(-1)?.to).to.equal(email);
    return /reset-password\?token=([\w-]+)/.exec(resets.at(-1)?.content.text ?? '')?.[1] ?? 'none';
  }

  it('forgot -> link -> new password; ends every session, and the link works once', async () => {
    const { agent, email, password } = await signUp();
    const token = await getToken(email);
    // Asking doesn't change anything yet.
    await agent.get('/api/auth/me').expect(200);

    const res = await reset(token).expect(200);
    expect(res.headers).to.not.have.property('set-cookie');
    await agent.get('/api/auth/me').expect(401);
    await login(email, password).expect(401);
    await login(email, NEW_PASSWORD).expect(200);

    expect(errorOf(await reset(token, 'another-pass1').expect(400)).code).to.equal('TOKEN_USED');
    await login(email, NEW_PASSWORD).expect(200);
  });

  it('answers the same for a known and an unknown address', async () => {
    const { email } = await signUp();
    const known = await forgot(email).expect(200);
    const unknown = await forgot('nobody@example.test').expect(200);
    expect(unknown.body).to.deep.equal(known.body);
    await forgot('nonsense').expect(400);
  });

  it('a weak password is refused without using up the link', async () => {
    const { email } = await signUp();
    const token = await getToken(email);
    const error = errorOf(await reset(token, 'short').expect(400));
    expect(error.details?.[0]).to.include({ field: 'password' });
    await reset(token).expect(200);
  });

  it('only one of two requests at once can use a link', async () => {
    const { email } = await signUp();
    const token = await getToken(email);
    const statuses = (await Promise.all([reset(token), reset(token)])).map((res) => res.status);
    expect(statuses.sort()).to.deep.equal([200, 400]);
  });

  it('refuses unknown links and those of another kind', async () => {
    await signUp();
    expect(errorOf(await reset(generateToken()).expect(400)).code).to.equal('TOKEN_INVALID');
    const { email } = await signUp();
    const token = await getToken(email);
    const res = await request(app).get('/api/auth/verify-email').query({ token }).expect(400);
    expect(errorOf(res).code).to.equal('TOKEN_INVALID');
  });

  it('a newer link, or changing the password in the app, stops the old link', async () => {
    const { agent, email, password } = await signUp();
    const first = await getToken(email);
    await AuthToken.collection.updateMany({}, { $set: { createdAt: new Date(0) } });
    const second = await getToken(email);
    expect(errorOf(await reset(first).expect(400)).code).to.equal('TOKEN_INVALID');

    await agent
      .patch('/api/users/me/password')
      .send({ currentPassword: password, newPassword: 'changed-pass1' })
      .expect(200);
    expect(errorOf(await reset(second).expect(400)).code).to.equal('TOKEN_INVALID');
    await login(email, 'changed-pass1').expect(200);
  });
});
