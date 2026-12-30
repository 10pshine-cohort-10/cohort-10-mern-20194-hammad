import type { IncomingMessage, ServerResponse } from 'node:http';
import { expect } from 'chai';
import { levelForResponse, shouldSkipLogging } from '../../../src/middlewares/requestLogger';
import { stripQuery } from '../../../src/utils/url';

const reqWithUrl = (url: string | undefined): IncomingMessage => ({ url }) as IncomingMessage;
const resWithStatus = (statusCode: number): ServerResponse => ({ statusCode }) as ServerResponse;

describe('requestLogger helpers', () => {
  describe('stripQuery', () => {
    it('removes the query string so secret values never reach the logs', () => {
      expect(stripQuery('/missing?token=example-secret')).to.equal('/missing');
    });

    it('returns a URL without a query unchanged', () => {
      expect(stripQuery('/api/notes/1')).to.equal('/api/notes/1');
    });

    it('returns an empty string for a missing URL', () => {
      expect(stripQuery(undefined)).to.equal('');
    });
  });

  describe('shouldSkipLogging', () => {
    it('skips the health endpoint, with or without a trailing slash or query', () => {
      expect(shouldSkipLogging(reqWithUrl('/api/health'))).to.equal(true);
      expect(shouldSkipLogging(reqWithUrl('/api/health/'))).to.equal(true);
      expect(shouldSkipLogging(reqWithUrl('/api/health?probe=1'))).to.equal(true);
    });

    it('logs paths that only start with the health path', () => {
      expect(shouldSkipLogging(reqWithUrl('/api/healthcheck'))).to.equal(false);
      expect(shouldSkipLogging(reqWithUrl('/api/health/extra'))).to.equal(false);
      expect(shouldSkipLogging(reqWithUrl(undefined))).to.equal(false);
    });
  });

  describe('levelForResponse', () => {
    const req = reqWithUrl('/api/notes');

    it('uses error for 5xx and for thrown errors', () => {
      expect(levelForResponse(req, resWithStatus(500))).to.equal('error');
      expect(levelForResponse(req, resWithStatus(200), new Error('boom'))).to.equal('error');
    });

    it('uses warn for 4xx and info otherwise', () => {
      expect(levelForResponse(req, resWithStatus(404))).to.equal('warn');
      expect(levelForResponse(req, resWithStatus(201))).to.equal('info');
    });
  });
});
