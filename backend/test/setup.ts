import chai from 'chai';
import chaiAsPromised from 'chai-as-promised';
import sinon from 'sinon';
import sinonChai from 'sinon-chai';

// Runs before any test file is loaded, so src/config/env.ts sees these values.
// dotenv never overrides variables that are already set.
process.env.NODE_ENV = 'test';
process.env.LOG_LEVEL = 'silent';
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
