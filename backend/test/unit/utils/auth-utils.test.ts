import { expect } from 'chai';
import jwt from 'jsonwebtoken';
import sinon from 'sinon';
import { UnauthorizedError } from '../../../src/utils/AppError';
import { AUTH_COOKIE_NAME, clearAuthCookie, setAuthCookie } from '../../../src/utils/cookies';
import { durationToMs } from '../../../src/utils/duration';
import { createTokenService } from '../../../src/utils/jwt';
import { createPasswordHasher } from '../../../src/utils/password';
import { mockResponse } from '../../helpers/mockReqRes';

const SECRET = 'unit-test-secret-that-is-at-least-32-characters';

describe('durationToMs', () => {
  it('converts seconds, minutes, hours and days', () => {
    expect(durationToMs('30s')).to.equal(30_000);
    expect(durationToMs('15m')).to.equal(900_000);
    expect(durationToMs('12h')).to.equal(43_200_000);
    expect(durationToMs('1d')).to.equal(86_400_000);
  });

  it('throws for anything else', () => {
    for (const bad of ['', '1', 'd', '0d', '1w', '1.5h', ' 1d']) {
      expect(() => durationToMs(bad), bad).to.throw(/Invalid duration/);
    }
  });
});

describe('token service', () => {
  const tokens = createTokenService({ secret: SECRET, expiresInSeconds: 60 });

  it('round-trips the user id and token version', () => {
    const token = tokens.sign({ sub: 'user-1', tv: 3 });
    expect(tokens.verify(token)).to.deep.equal({ sub: 'user-1', tv: 3 });
  });

  it('rejects a token signed with another secret', () => {
    const forged = createTokenService({
      secret: 'another-secret-that-is-also-32-characters-long',
      expiresInSeconds: 60,
    }).sign({ sub: 'user-1', tv: 0 });

    expect(() => tokens.verify(forged))
      .to.throw(UnauthorizedError)
      .with.property('code', 'INVALID_TOKEN');
  });

  it('rejects an expired token', () => {
    const clock = sinon.useFakeTimers({ now: Date.now(), toFake: ['Date'] });
    const token = tokens.sign({ sub: 'user-1', tv: 0 });
    clock.tick(61_000);

    expect(() => tokens.verify(token)).to.throw(UnauthorizedError);
  });

  it('rejects an unsigned ("alg: none") token and garbage', () => {
    const unsigned = jwt.sign({ tv: 0 }, '', { algorithm: 'none', subject: 'user-1' });
    expect(() => tokens.verify(unsigned)).to.throw(UnauthorizedError);
    expect(() => tokens.verify('not-a-jwt')).to.throw(UnauthorizedError);
  });

  it('rejects a validly signed token with the wrong payload shape', () => {
    const wrongShape = jwt.sign({ role: 'admin' }, SECRET, { algorithm: 'HS256' });
    expect(() => tokens.verify(wrongShape))
      .to.throw(UnauthorizedError)
      .with.property('code', 'INVALID_TOKEN');
  });
});

describe('password hasher', () => {
  // 4 rounds keeps the test fast; production uses BCRYPT_ROUNDS (12).
  const passwords = createPasswordHasher(4);

  it('hashes so that only the original password matches', async () => {
    const hash = await passwords.hash('notes4ever');

    expect(hash).to.not.equal('notes4ever');
    expect(await passwords.compare('notes4ever', hash)).to.equal(true);
    expect(await passwords.compare('notes4never', hash)).to.equal(false);
  });
});

describe('auth cookie', () => {
  const config = { secure: true, maxAgeMs: 86_400_000 };

  it('sets an httpOnly, sameSite=lax cookie with the session lifetime', () => {
    const res = mockResponse();
    setAuthCookie(res, 'jwt-value', config);

    expect(res.cookie).to.have.been.calledOnceWithExactly(AUTH_COOKIE_NAME, 'jwt-value', {
      httpOnly: true,
      sameSite: 'lax',
      secure: true,
      path: '/',
      maxAge: 86_400_000,
    });
  });

  it('clears the cookie with matching options', () => {
    const res = mockResponse();
    clearAuthCookie(res, { ...config, secure: false });

    expect(res.clearCookie).to.have.been.calledOnceWithExactly(AUTH_COOKIE_NAME, {
      httpOnly: true,
      sameSite: 'lax',
      secure: false,
      path: '/',
    });
  });
});
