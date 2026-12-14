import { expect } from 'chai';
import request from 'supertest';
import { createApp } from '../../src/app';
import { User } from '../../src/models/user.model';
import type { ApiErrorBody, ApiSuccess } from '../../src/types/api';
import type { PublicUser } from '../../src/types/user';
import { buildRegisterInput } from '../helpers/factories';
import { useMemoryDb } from '../helpers/memoryDb';

type UserBody = ApiSuccess<{ user: PublicUser }>;

/** The Set-Cookie header for the auth cookie, if the response has one. */
function authCookie(res: request.Response): string | undefined {
  const header = res.headers['set-cookie'] as string[] | string | undefined;
  const cookies = Array.isArray(header) ? header : header ? [header] : [];
  return cookies.find((cookie) => cookie.startsWith('token='));
}

describe('Auth API (integration)', () => {
  const app = createApp();

  useMemoryDb();

  before(async () => {
    // The unique email index must exist before the duplicate-email test.
    await User.init();
  });

  it('register -> me -> logout -> me, with an httpOnly session cookie', async () => {
    const agent = request.agent(app);
    const input = buildRegisterInput({ email: '  Ada@Example.test ' });

    const registered = await agent.post('/api/auth/register').send(input).expect(201);
    const registeredBody = registered.body as UserBody;
    const cookie = authCookie(registered);

    expect(registeredBody.data.user).to.include({
      name: input.name,
      email: 'ada@example.test',
      isVerified: false,
    });
    expect(registeredBody.data.user).to.not.have.any.keys('passwordHash', 'tokenVersion', '_id');
    expect(cookie)
      .to.match(/HttpOnly/i)
      .and.match(/SameSite=Lax/i)
      .and.match(/Path=\//);

    const me = await agent.get('/api/auth/me').expect(200);
    expect((me.body as UserBody).data.user.id).to.equal(registeredBody.data.user.id);

    const loggedOut = await agent.post('/api/auth/logout').expect(200);
    expect(authCookie(loggedOut)).to.match(/^token=;/);

    const afterLogout = await agent.get('/api/auth/me').expect(401);
    expect((afterLogout.body as ApiErrorBody).error.code).to.equal('AUTH_REQUIRED');
  });

  it('stores only a bcrypt hash of the password', async () => {
    const input = buildRegisterInput();
    await request(app).post('/api/auth/register').send(input).expect(201);

    const stored = await User.findOne({ email: input.email }).select('+passwordHash').lean();
    expect(stored?.passwordHash).to.match(/^\$2[aby]\$12\$/);
    expect(stored?.passwordHash).to.not.include(input.password);
  });

  it('logs in with the right password and accepts the token as a Bearer header', async () => {
    const input = buildRegisterInput();
    await request(app).post('/api/auth/register').send(input).expect(201);

    const login = await request(app)
      .post('/api/auth/login')
      .send({ email: input.email.toUpperCase(), password: input.password })
      .expect(200);
    const token = authCookie(login)?.split(';')[0]?.replace('token=', '');
    expect(token).to.be.a('string').and.not.equal('');

    const me = await request(app).get('/api/auth/me').set('Authorization', `Bearer ${token}`);
    expect(me.status).to.equal(200);
  });

  it('answers a wrong password and an unknown email identically', async () => {
    const input = buildRegisterInput();
    await request(app).post('/api/auth/register').send(input).expect(201);

    const wrongPassword = await request(app)
      .post('/api/auth/login')
      .send({ email: input.email, password: 'wrong-password-1' })
      .expect(401);
    const unknownEmail = await request(app)
      .post('/api/auth/login')
      .send({ email: 'nobody@example.test', password: 'wrong-password-1' })
      .expect(401);

    for (const res of [wrongPassword, unknownEmail]) {
      expect((res.body as ApiErrorBody).error).to.include({
        code: 'INVALID_CREDENTIALS',
        message: 'Invalid email or password',
      });
      expect(authCookie(res)).to.equal(undefined);
    }
  });

  it('rejects a duplicate email with 409 EMAIL_TAKEN', async () => {
    const input = buildRegisterInput();
    await request(app).post('/api/auth/register').send(input).expect(201);

    const res = await request(app)
      .post('/api/auth/register')
      .send({ ...input, email: input.email.toUpperCase() })
      .expect(409);
    expect((res.body as ApiErrorBody).error.code).to.equal('EMAIL_TAKEN');
  });

  it('gives simultaneous signups with one email a single 201 and a 409 EMAIL_TAKEN', async () => {
    const input = buildRegisterInput();
    const responses = await Promise.all(
      [1, 2, 3].map(() => request(app).post('/api/auth/register').send(input)),
    );

    const statuses = responses.map((res) => res.status).sort();
    expect(statuses).to.deep.equal([201, 409, 409]);
    for (const res of responses.filter((r) => r.status === 409)) {
      expect((res.body as ApiErrorBody).error.code).to.equal('EMAIL_TAKEN');
    }
    expect(await User.countDocuments({ email: input.email.toLowerCase() })).to.equal(1);
  });

  it('rejects invalid registration input with 400 and field details', async () => {
    const res = await request(app)
      .post('/api/auth/register')
      .send({ name: 'A', email: 'not-an-email', password: 'short' })
      .expect(400);
    const body = res.body as ApiErrorBody;

    expect(body.error.code).to.equal('VALIDATION_ERROR');
    expect(body.error.details.map((detail) => detail.field)).to.include.members([
      'name',
      'email',
      'password',
    ]);
  });

  it('ends every session when tokenVersion is bumped', async () => {
    const agent = request.agent(app);
    const input = buildRegisterInput();
    await agent.post('/api/auth/register').send(input).expect(201);

    await User.updateOne({ email: input.email }, { $inc: { tokenVersion: 1 } });

    const res = await agent.get('/api/auth/me').expect(401);
    expect((res.body as ApiErrorBody).error.code).to.equal('SESSION_REVOKED');
  });

  it('rejects a tampered token', async () => {
    const res = await request(app)
      .get('/api/auth/me')
      .set('Cookie', 'token=eyJhbGciOiJIUzI1NiJ9.eyJ0diI6MH0.forged')
      .expect(401);
    expect((res.body as ApiErrorBody).error.code).to.equal('INVALID_TOKEN');
  });
});
