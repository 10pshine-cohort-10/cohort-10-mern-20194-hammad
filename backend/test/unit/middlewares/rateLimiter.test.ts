import { expect } from 'chai';
import express, { type RequestHandler } from 'express';
import request from 'supertest';
import { createErrorHandler } from '../../../src/middlewares/errorHandler';
import {
  createRateLimiters,
  DEFAULT_RATE_LIMITS,
  NO_RATE_LIMITS,
} from '../../../src/middlewares/rateLimiter';
import { mockLogger } from '../../helpers/mockReqRes';

describe('rate limiters', () => {
  const log = mockLogger();

  function appWith(limiter: RequestHandler): express.Express {
    const app = express();
    app.use((req, _res, next) => {
      req.log = log as unknown as typeof req.log;
      next();
    });
    app.get('/', limiter, (_req, res) => void res.sendStatus(204));
    app.use(createErrorHandler({ isProduction: true }));
    return app;
  }

  it('lets the tenth request through but not the eleventh, and logs it without the address', async () => {
    const app = appWith(createRateLimiters(DEFAULT_RATE_LIMITS).auth);
    for (let i = 0; i < 10; i++) await request(app).get('/').expect(204);
    expect(log.warn).to.not.have.been.called;

    await request(app).get('/').expect(429);
    expect(log.warn).to.have.been.calledWithExactly(
      { limiter: 'auth', userId: undefined },
      'rate_limit.hit',
    );
  });

  it('lets everything through when turned off', async () => {
    const app = appWith(createRateLimiters(NO_RATE_LIMITS).auth);
    for (let i = 0; i < 12; i++) await request(app).get('/').expect(204);
  });
});
