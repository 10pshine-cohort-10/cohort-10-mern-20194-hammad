import { expect } from 'chai';
import request from 'supertest';
import { createApp } from '../../src/app';
import type { HealthData } from '../../src/controllers/health.controller';
import type { ApiSuccess } from '../../src/types/api';
import { useMemoryDb } from '../helpers/memoryDb';

describe('GET /api/health (integration)', () => {
  const app = createApp();

  useMemoryDb();

  it('returns 200 with the database up and a request id header', async () => {
    const res = await request(app).get('/api/health').expect(200);
    const body = res.body as ApiSuccess<HealthData>;

    expect(body.success).to.equal(true);
    expect(body.data.status).to.equal('ok');
    expect(body.data.db).to.equal('up');
    expect(body.data.uptime).to.be.a('number');
    expect(new Date(body.data.timestamp).toISOString()).to.equal(body.data.timestamp);
    expect(res.headers['x-request-id']).to.be.a('string');
  });
});
