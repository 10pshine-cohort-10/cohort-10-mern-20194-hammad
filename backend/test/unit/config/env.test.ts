import { expect } from 'chai';
import { parseEnv } from '../../../src/config/env';

describe('parseEnv', () => {
  const valid = {
    MONGODB_URI: 'mongodb://localhost:27017/inkwell',
    JWT_SECRET: 'a-test-secret-that-is-at-least-32-characters',
  };

  it('applies defaults for optional settings', () => {
    const env = parseEnv(valid);

    expect(env).to.include({
      NODE_ENV: 'development',
      PORT: 5000,
      LOG_LEVEL: 'info',
      CLIENT_URL: 'http://localhost:5173',
      MONGODB_URI: valid.MONGODB_URI,
      JWT_EXPIRES_IN: '1d',
    });
    expect(env.COOKIE_SECURE).to.equal(undefined);
  });

  it('coerces PORT to a number and accepts mongodb+srv URIs', () => {
    const env = parseEnv({
      ...valid,
      PORT: '8080',
      MONGODB_URI: 'mongodb+srv://cluster.example.net/inkwell',
    });

    expect(env.PORT).to.equal(8080);
    expect(env.MONGODB_URI).to.match(/^mongodb\+srv:/);
  });

  it('treats empty email settings as not set', () => {
    for (const source of [valid, { ...valid, SMTP_HOST: '', SMTP_PORT: '', SMTP_SECURE: '' }]) {
      const env = parseEnv(source);
      expect(env.SMTP_HOST).to.equal(undefined);
      expect(env).to.include({
        SMTP_PORT: 587,
        SMTP_SECURE: false,
        MAIL_FROM: 'Inkwell <no-reply@inkwell.local>',
      });
    }
  });

  it('reads the email settings, and wants the user and password together', () => {
    const smtp = { ...valid, SMTP_HOST: 'localhost', SMTP_PORT: '1025', SMTP_SECURE: 'true' };
    expect(parseEnv(smtp)).to.include({
      SMTP_HOST: 'localhost',
      SMTP_PORT: 1025,
      SMTP_SECURE: true,
    });
    expect(() => parseEnv({ ...smtp, SMTP_USER: 'me' })).to.throw(/SMTP_PASS: Set both/);
    expect(() => parseEnv({ ...smtp, SMTP_SECURE: 'yes' })).to.throw(/SMTP_SECURE must be/);
  });

  it('has a default AI model, and treats an empty key as not set', () => {
    const env = parseEnv({ ...valid, GROQ_API_KEY: '', GROQ_MODEL: '' });
    expect(env.GROQ_API_KEY).to.equal(undefined);
    expect(env.GROQ_MODEL).to.equal('openai/gpt-oss-120b');
    expect(parseEnv({ ...valid, GROQ_API_KEY: 'k', GROQ_MODEL: 'm' })).to.include({
      GROQ_API_KEY: 'k',
      GROQ_MODEL: 'm',
    });
  });

  it('wants all the Cloudinary settings, or none', () => {
    const all = { CLOUDINARY_CLOUD_NAME: 'c', CLOUDINARY_API_KEY: 'k', CLOUDINARY_API_SECRET: 's' };
    expect(parseEnv({ ...valid, ...all })).to.include(all);
    expect(parseEnv({ ...valid, CLOUDINARY_API_KEY: '' }).CLOUDINARY_API_KEY).to.equal(undefined);
    expect(() => parseEnv({ ...valid, ...all, CLOUDINARY_API_SECRET: '' })).to.throw(
      /Set CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY and/,
    );
  });

  it('returns a frozen object', () => {
    expect(Object.isFrozen(parseEnv(valid))).to.equal(true);
  });

  it('lists every problem in one error', () => {
    expect(() => parseEnv({ PORT: 'abc', NODE_ENV: 'staging' }))
      .to.throw(/Invalid environment configuration/)
      .and.satisfy((err: Error) =>
        ['PORT', 'NODE_ENV', 'MONGODB_URI', 'JWT_SECRET'].every((field) =>
          err.message.includes(field),
        ),
      );
  });

  it('normalizes CLIENT_URL to a bare origin for CORS', () => {
    expect(parseEnv({ ...valid, CLIENT_URL: 'http://localhost:5173/' }).CLIENT_URL).to.equal(
      'http://localhost:5173',
    );
  });

  it('rejects a CLIENT_URL with a path or a non-http(s) scheme', () => {
    expect(() => parseEnv({ ...valid, CLIENT_URL: 'http://localhost:5173/app' })).to.throw(
      /CLIENT_URL must be an origin only/,
    );
    expect(() => parseEnv({ ...valid, CLIENT_URL: 'ftp://example.com' })).to.throw(
      /CLIENT_URL must be an http\(s\) URL/,
    );
  });

  it('allows only CLIENT_URL by default, or the listed origins', () => {
    const url = { ...valid, CLIENT_URL: 'https://inkwell.example' };
    for (const source of [url, { ...url, CORS_ORIGINS: '' }]) {
      expect(parseEnv(source).CORS_ORIGINS).to.deep.equal(['https://inkwell.example']);
    }
    expect(
      parseEnv({ ...url, CORS_ORIGINS: 'https://inkwell.example/, http://localhost:4173' })
        .CORS_ORIGINS,
    ).to.deep.equal(['https://inkwell.example', 'http://localhost:4173']);
  });

  it('rejects a bad origin in CORS_ORIGINS, a wildcard, or a list without CLIENT_URL', () => {
    const own = 'http://localhost:5173';
    for (const [list, message] of [
      [`${own},https://a.example/app`, /Each of CORS_ORIGINS must be an origin only/],
      [`${own},ftp://a.example`, /Each of CORS_ORIGINS must be an http\(s\) URL/],
      ['*', /Each of CORS_ORIGINS must be an http\(s\) URL/],
      [`${own},`, /Each of CORS_ORIGINS must be an http\(s\) URL/],
      ['https://a.example', /CORS_ORIGINS must include CLIENT_URL/],
    ] as const) {
      expect(() => parseEnv({ ...valid, CORS_ORIGINS: list })).to.throw(message);
    }
  });

  it('leaves ENABLE_DOCS open unless it is set', () => {
    expect(parseEnv({ ...valid, ENABLE_DOCS: '' }).ENABLE_DOCS).to.equal(undefined);
    expect(parseEnv({ ...valid, ENABLE_DOCS: 'false' }).ENABLE_DOCS).to.equal(false);
    expect(() => parseEnv({ ...valid, ENABLE_DOCS: 'yes' })).to.throw(/ENABLE_DOCS must be/);
  });

  it('trusts no proxy by default, and wants a number of them', () => {
    expect(parseEnv({ ...valid, TRUST_PROXY: '' }).TRUST_PROXY).to.equal(0);
    expect(parseEnv({ ...valid, TRUST_PROXY: '1' }).TRUST_PROXY).to.equal(1);
    expect(() => parseEnv({ ...valid, TRUST_PROXY: 'true' })).to.throw(/TRUST_PROXY/);
  });

  it('requires a JWT_SECRET of at least 32 characters', () => {
    expect(() => parseEnv({ ...valid, JWT_SECRET: 'too-short' })).to.throw(
      /JWT_SECRET must be at least 32 characters/,
    );
  });

  it('validates JWT_EXPIRES_IN and parses COOKIE_SECURE', () => {
    expect(parseEnv({ ...valid, JWT_EXPIRES_IN: '12h' }).JWT_EXPIRES_IN).to.equal('12h');
    expect(() => parseEnv({ ...valid, JWT_EXPIRES_IN: 'forever' })).to.throw(/JWT_EXPIRES_IN/);
    expect(parseEnv({ ...valid, COOKIE_SECURE: 'true' }).COOKIE_SECURE).to.equal(true);
    expect(parseEnv({ ...valid, COOKIE_SECURE: 'false' }).COOKIE_SECURE).to.equal(false);
    expect(() => parseEnv({ ...valid, COOKIE_SECURE: 'yes' })).to.throw(/COOKIE_SECURE/);
  });

  it('defaults TRASH_RETENTION_DAYS to 30 and needs a whole number of days', () => {
    expect(parseEnv(valid).TRASH_RETENTION_DAYS).to.equal(30);
    expect(parseEnv({ ...valid, TRASH_RETENTION_DAYS: '7' }).TRASH_RETENTION_DAYS).to.equal(7);
    for (const bad of ['0', '1.5', 'week']) {
      expect(() => parseEnv({ ...valid, TRASH_RETENTION_DAYS: bad })).to.throw(
        /TRASH_RETENTION_DAYS/,
      );
    }
  });

  it('reports an unparseable CLIENT_URL as a config error instead of crashing', () => {
    expect(() => parseEnv({ ...valid, CLIENT_URL: 'not-a-url' })).to.throw(
      /Invalid environment configuration[\s\S]*CLIENT_URL/,
    );
  });

  it('rejects a MONGODB_URI with the wrong scheme', () => {
    expect(() => parseEnv({ ...valid, MONGODB_URI: 'http://localhost:27017' })).to.throw(
      /MONGODB_URI must start with mongodb:\/\/ or mongodb\+srv:\/\//,
    );
  });
});
