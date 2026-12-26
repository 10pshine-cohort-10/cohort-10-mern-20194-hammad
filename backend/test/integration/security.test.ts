import { expect } from 'chai';
import type { Express } from 'express';
import sinon from 'sinon';
import request, { type Response } from 'supertest';
import { createApp } from '../../src/app';
import { env } from '../../src/config/env';
import { createContainer } from '../../src/container';
import type { RateLimits } from '../../src/middlewares/rateLimiter';
import type { ApiErrorBody } from '../../src/types/api';
import { buildRegisterInput } from '../helpers/factories';
import { useMemoryDb } from '../helpers/memoryDb';

const limitedApp = (rateLimits: Partial<RateLimits>): Express =>
  createApp(createContainer({ rateLimits }));

function expectLimited(res: Response, message: RegExp): void {
  expect(res.status).to.equal(429);
  const { error, requestId } = res.body as ApiErrorBody;
  expect(error.code).to.equal('TOO_MANY_REQUESTS');
  expect(error.message).to.match(message);
  expect(requestId).to.be.a('string');
  expect(Number(res.headers['retry-after'])).to.be.greaterThan(0);
}

describe('Security headers and CORS (integration)', () => {
  const app = createApp();

  it('sends the security headers, also with errors, and not the framework name', async () => {
    for (const path of ['/api/health', '/api/nowhere']) {
      const { headers } = await request(app).get(path);
      expect(headers).to.not.have.property('x-powered-by');
      expect(headers).to.include({
        'x-content-type-options': 'nosniff',
        'x-frame-options': 'DENY',
        'referrer-policy': 'no-referrer',
      });
      expect(headers['strict-transport-security']).to.match(/max-age=\d+/);
      const policy = headers['content-security-policy'];
      expect(policy).to.include("default-src 'none'");
      expect(policy).to.include("script-src 'self';");
      expect(policy).to.include("frame-ancestors 'none'");
    }
  });

  it('answers a preflight from an allowed origin only', async () => {
    const preflight = (origin: string) =>
      request(app)
        .options('/api/notes')
        .set('Origin', origin)
        .set('Access-Control-Request-Method', 'POST');

    const allowed = await preflight(env.CLIENT_URL);
    expect(allowed.headers['access-control-allow-origin']).to.equal(env.CLIENT_URL);
    expect(allowed.headers['access-control-allow-credentials']).to.equal('true');

    for (const origin of ['https://evil.example', `${env.CLIENT_URL}.evil.example`, 'null']) {
      const refused = await preflight(origin);
      expect(refused.headers).to.not.have.property('access-control-allow-origin');
    }
  });
});

describe('Rate limits (integration)', () => {
  useMemoryDb();

  it('limits login, register, forgot and reset together', async () => {
    const app = limitedApp({ auth: 4 });
    const input = buildRegisterInput();
    const { email, password } = input;
    await request(app).post('/api/auth/register').send(input).expect(201);
    const agent = request.agent(app);
    await agent.post('/api/auth/login').send({ email, password }).expect(200);
    await request(app).post('/api/auth/forgot-password').send({}).expect(400);
    await request(app).post('/api/auth/reset-password').send({}).expect(400);

    for (const path of ['login', 'register', 'forgot-password', 'reset-password']) {
      const res = await request(app).post(`/api/auth/${path}`).send({ email, password });
      expectLimited(res, /^Too many requests\. Please try again in 15 minutes\.$/);
    }
    // Someone logged in isn't affected.
    await agent.get('/api/auth/me').expect(200);
    await agent.post('/api/auth/logout').expect(200);
  });

  it('limits the whole API except health checks, readable for the frontend', async () => {
    const app = limitedApp({ api: 2 });
    await request(app).get('/api/notes').expect(401);
    await request(app).get('/api/nowhere').expect(404);

    const res = await request(app).get('/api/notes').set('Origin', env.CLIENT_URL);
    expectLimited(res, /15 minutes/);
    expect(res.headers['access-control-allow-origin']).to.equal(env.CLIENT_URL);
    expect((await request(app).get('/api/health')).status).to.not.equal(429);
  });

  it('lets requests through again when the window is over', async () => {
    const clock = sinon.useFakeTimers({ now: Date.now(), toFake: ['Date', 'setInterval'] });
    const app = limitedApp({ api: 1 });
    await request(app).get('/api/nowhere').expect(404);
    clock.tick(14.5 * 60_000);
    expectLimited(await request(app).get('/api/nowhere'), /in a minute\.$/);
    clock.tick(60_000);
    await request(app).get('/api/nowhere').expect(404);
  });

  it('ignores a made-up X-Forwarded-For, unless a proxy is trusted', async () => {
    const from = (app: Express, address: string) =>
      request(app).get('/api/nowhere').set('X-Forwarded-For', address);

    const direct = limitedApp({ api: 1 });
    await from(direct, '203.0.113.1').expect(404);
    await from(direct, '203.0.113.2').expect(429);

    const proxied = limitedApp({ api: 1 });
    proxied.set('trust proxy', 1);
    await from(proxied, '203.0.113.1').expect(404);
    await from(proxied, '203.0.113.2').expect(404);
    // The proxy adds the last address; the client can only make up those before it.
    await from(proxied, '198.51.100.7, 203.0.113.1').expect(429);
  });
});
