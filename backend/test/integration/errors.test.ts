import { expect } from 'chai';
import request from 'supertest';
import { createApp } from '../../src/app';
import { env } from '../../src/config/env';
import type { ApiErrorBody } from '../../src/types/api';

describe('Error handling (integration)', () => {
  const app = createApp();

  it('returns a 404 error body for an unknown route, with a matching request id', async () => {
    const res = await request(app).get('/api/does-not-exist').expect(404);
    const body = res.body as ApiErrorBody;

    expect(res.headers['content-type']).to.match(/application\/json/);
    expect(body.success).to.equal(false);
    expect(body.error.code).to.equal('ROUTE_NOT_FOUND');
    expect(body.error.message).to.equal('Route GET /api/does-not-exist not found');
    expect(body.error.details).to.deep.equal([]);
    expect(body.requestId).to.be.a('string');
    expect(res.headers['x-request-id']).to.equal(body.requestId);
  });

  it('returns 400 INVALID_JSON for a malformed JSON body', async () => {
    const res = await request(app)
      .post('/api/health')
      .set('Content-Type', 'application/json')
      .send('{"title": ')
      .expect(400);
    const body = res.body as ApiErrorBody;

    expect(body.error.code).to.equal('INVALID_JSON');
  });

  it('returns 415 UNSUPPORTED_MEDIA_TYPE for an unsupported charset or encoding', async () => {
    const charset = await request(app)
      .post('/api/health')
      .set('Content-Type', 'application/json; charset=iso-8859-1')
      .send('{"a":1}')
      .expect(415);
    const encoding = await request(app)
      .post('/api/health')
      .set('Content-Type', 'application/json')
      .set('Content-Encoding', 'compress')
      .send('{"a":1}')
      .expect(415);

    for (const res of [charset, encoding]) {
      expect((res.body as ApiErrorBody).error.code).to.equal('UNSUPPORTED_MEDIA_TYPE');
    }
  });

  it('keeps CORS headers on the error response for a malformed JSON body', async () => {
    // The configured origin after normalization (a trailing slash in CLIENT_URL is removed).
    const origin = env.CLIENT_URL;
    const res = await request(app)
      .post('/api/health')
      .set('Origin', origin)
      .set('Content-Type', 'application/json')
      .send('{')
      .expect(400);

    expect(res.headers['access-control-allow-origin']).to.equal(origin);
    expect(res.headers['access-control-allow-credentials']).to.equal('true');
  });
});
