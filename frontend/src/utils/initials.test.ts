import { initials } from './initials';

describe('initials', () => {
  it('handles one name, many names and blanks', () => {
    expect(initials('Ada')).toBe('A');
    expect(initials('  ada  king lovelace ')).toBe('AL');
    expect(initials('')).toBe('?');
  });
});
