import { DEFAULT_PREFERENCES, PREFERENCES_KEY, readPreferences, writePreferences } from './storage';

describe('preferences storage', () => {
  afterEach(() => {
    jest.restoreAllMocks();
    localStorage.clear();
  });

  it('reads back what was written', () => {
    writePreferences({ theme: 'dark', viewMode: 'list' });
    expect(readPreferences()).toEqual({ theme: 'dark', viewMode: 'list' });
  });

  it('falls back to the defaults when nothing usable is stored', () => {
    expect(readPreferences()).toEqual(DEFAULT_PREFERENCES);
    for (const broken of ['{oops', 'null', '"dark"', '{"theme":"neon","viewMode":3}']) {
      localStorage.setItem(PREFERENCES_KEY, broken);
      expect(readPreferences()).toEqual(DEFAULT_PREFERENCES);
    }
  });

  it('keeps the valid half of a half-broken value', () => {
    localStorage.setItem(PREFERENCES_KEY, '{"theme":"light","viewMode":"table"}');
    expect(readPreferences()).toEqual({ theme: 'light', viewMode: 'grid' });
  });

  it('survives a browser that blocks storage', () => {
    const blocked = (): never => {
      throw new DOMException('Denied', 'SecurityError');
    };
    jest.spyOn(Storage.prototype, 'getItem').mockImplementation(blocked);
    jest.spyOn(Storage.prototype, 'setItem').mockImplementation(blocked);
    expect(readPreferences()).toEqual(DEFAULT_PREFERENCES);
    expect(() => writePreferences(DEFAULT_PREFERENCES)).not.toThrow();
  });
});
