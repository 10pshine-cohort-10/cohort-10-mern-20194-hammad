import { applyTheme, resolveTheme } from './theme';

function mockPrefersDark(dark: boolean): void {
  window.matchMedia = jest.fn().mockReturnValue({ matches: dark }) as typeof window.matchMedia;
}

describe('theme', () => {
  it('uses an explicit light or dark choice as is', () => {
    expect(resolveTheme('light')).toBe('light');
    expect(resolveTheme('dark')).toBe('dark');
  });

  it('follows the system setting for "system"', () => {
    mockPrefersDark(true);
    expect(resolveTheme('system')).toBe('dark');
    mockPrefersDark(false);
    expect(resolveTheme('system')).toBe('light');
  });

  it('sets data-theme on <html>', () => {
    applyTheme('dark');
    expect(document.documentElement.dataset.theme).toBe('dark');
  });
});
