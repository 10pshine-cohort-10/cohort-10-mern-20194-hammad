// src/config.ts reads import.meta.env, which Jest cannot run. jest.resolver.cjs must
// load __mocks__/config.ts instead; this test fails if that swap ever stops working.
import { API_URL, SOCKET_URL } from './config';

describe('config in tests', () => {
  it('resolves to the __mocks__/config.ts stand-in', () => {
    expect(API_URL).toBe('/api');
    expect(SOCKET_URL).toBe('http://localhost:5000');
  });
});
