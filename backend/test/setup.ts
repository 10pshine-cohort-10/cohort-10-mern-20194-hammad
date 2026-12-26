import chai from 'chai';
import chaiAsPromised from 'chai-as-promised';
import sinon from 'sinon';
import sinonChai from 'sinon-chai';

// Runs before any test file is loaded, so src/config/env.ts sees these values.
// dotenv never overrides variables that are already set.
process.env.NODE_ENV = 'test';
process.env.LOG_LEVEL = 'silent';
// The defaults, whatever backend/.env says.
process.env.CORS_ORIGINS = '';
process.env.TRUST_PROXY = '';
process.env.ENABLE_DOCS = '';
// Never send real emails, whatever backend/.env says.
process.env.SMTP_HOST = '';
process.env.SMTP_USER = '';
process.env.SMTP_PASS = '';
// Nor upload or delete real files.
process.env.CLOUDINARY_CLOUD_NAME = '';
process.env.CLOUDINARY_API_KEY = '';
process.env.CLOUDINARY_API_SECRET = '';
// Nor ask a real AI model.
process.env.GROQ_API_KEY = '';
process.env.MONGODB_URI ??= 'mongodb://127.0.0.1:27017/inkwell-test';
process.env.JWT_SECRET ??= 'test-only-jwt-secret-that-is-at-least-32-chars';

// expect(promise).to.be.rejectedWith(...) and expect(stub).to.have.been.calledWith(...)
chai.use(chaiAsPromised);
chai.use(sinonChai);

/** Mocha root hooks: undo every sinon stub/spy/fake after each test. */
export const mochaHooks = {
  afterEach(): void {
    sinon.restore();
  },
};
