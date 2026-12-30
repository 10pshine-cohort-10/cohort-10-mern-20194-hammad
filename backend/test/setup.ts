import sinon from 'sinon';

// Runs before any test file is loaded, so src/config/env.ts sees these values.
// dotenv never overrides variables that are already set.
process.env.NODE_ENV = 'test';
process.env.LOG_LEVEL = 'silent';
process.env.MONGODB_URI ??= 'mongodb://127.0.0.1:27017/inkwell-test';

/** Mocha root hooks: undo every sinon stub/spy/fake after each test. */
export const mochaHooks = {
  afterEach(): void {
    sinon.restore();
  },
};
