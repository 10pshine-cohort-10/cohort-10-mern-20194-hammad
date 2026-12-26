/** @type {import('jest').Config} */
module.exports = {
  testEnvironment: 'jsdom',
  roots: ['<rootDir>/src'],
  testMatch: ['**/*.test.{ts,tsx}'],
  moduleFileExtensions: ['ts', 'tsx', 'js', 'jsx', 'json'],
  setupFiles: ['<rootDir>/jest.polyfills.cjs'],
  setupFilesAfterEnv: ['<rootDir>/jest.setup.ts'],
  // react-router 8 and its dependencies ship only ES modules; let Babel compile them
  // (and nothing else in node_modules) to CommonJS for Jest.
  transformIgnorePatterns: ['/node_modules/(?!(react-router|@remix-run/route-pattern|cookie-es)/)'],
  // .mjs too: cookie-es (used by react-router) ships .mjs files.
  transform: { '\\.(mjs|[jt]sx?)$': 'babel-jest' },
  // Each jsdom worker is memory-hungry; more than two can exhaust RAM on a laptop.
  maxWorkers: 2,
  // Swaps src/config.ts for __mocks__/config.ts (see jest.resolver.cjs).
  resolver: '<rootDir>/jest.resolver.cjs',
  moduleNameMapper: {
    '\\.(css|scss)$': 'identity-obj-proxy',
    '\\.(png|jpe?g|gif|svg|webp|ico)$': '<rootDir>/__mocks__/fileMock.ts',
  },
  collectCoverageFrom: [
    'src/**/*.{ts,tsx}',
    '!src/main.tsx',
    '!src/**/*.d.ts',
    '!src/test-utils/**',
    '!src/**/__mocks__/**',
  ],
  coverageDirectory: 'coverage',
  coverageReporters: ['text', 'lcov'],
  // Tests with coverage fail below this.
  coverageThreshold: {
    global: { lines: 80, statements: 80, functions: 80, branches: 80 },
  },
};
