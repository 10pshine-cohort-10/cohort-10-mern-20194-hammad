// Test stand-in for src/config.ts (added in step 6). The real file reads import.meta.env,
// which Jest cannot parse; jest.resolver.cjs loads this file instead. Keep the exports
// in step with src/config.ts.
export const API_URL = '/api';
export const SOCKET_URL = 'http://localhost:5000';
