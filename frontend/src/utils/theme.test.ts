/// <reference types="node" />
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { PREFERENCES_KEY, writePreferences } from './storage';
import { applyTheme, nextTheme, onSystemThemeChange, resolveTheme } from './theme';

function mockPrefersDark(dark: boolean): void {
  window.matchMedia = jest.fn().mockReturnValue({ matches: dark }) as typeof window.matchMedia;
}

const shown = (): string | undefined => document.documentElement.dataset.theme;

afterEach(() => {
  delete (window as { matchMedia?: unknown }).matchMedia;
  localStorage.clear();
});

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
    expect(shown()).toBe('dark');
  });

  it('steps through all three themes, changing what is shown on the first press', () => {
    expect(nextTheme('system', 'light')).toBe('dark');
    expect(nextTheme('dark', 'light')).toBe('light');
    expect(nextTheme('light', 'light')).toBe('system');
    expect(nextTheme('system', 'dark')).toBe('light');
    expect(nextTheme('light', 'dark')).toBe('dark');
    expect(nextTheme('dark', 'dark')).toBe('system');
  });

  it('listens for system changes until cleaned up, where the browser supports it', () => {
    const query = { matches: false, addEventListener: jest.fn(), removeEventListener: jest.fn() };
    window.matchMedia = jest.fn().mockReturnValue(query);
    const callback = jest.fn();
    onSystemThemeChange(callback)();
    expect(query.addEventListener).toHaveBeenCalledWith('change', callback);
    expect(query.removeEventListener).toHaveBeenCalledWith('change', callback);

    delete (window as { matchMedia?: unknown }).matchMedia;
    expect(() => onSystemThemeChange(callback)()).not.toThrow();
  });
});

describe('public/theme-init.js', () => {
  const script = readFileSync(join(__dirname, '../../public/theme-init.js'), 'utf8');
  /** Runs the script the way the <script> tag in index.html does. */
  const run = (): void => {
    delete document.documentElement.dataset.theme;
    window.eval(script);
  };

  it('applies the stored theme before the app loads', () => {
    mockPrefersDark(false);
    writePreferences({ theme: 'dark', viewMode: 'grid' });
    run();
    expect(shown()).toBe('dark');
  });

  it('follows the system for "system", nothing stored, or a broken value', () => {
    mockPrefersDark(true);
    for (const stored of [null, '{"theme":"system"}', '{oops']) {
      localStorage.clear();
      if (stored) localStorage.setItem(PREFERENCES_KEY, stored);
      run();
      expect(shown()).toBe('dark');
    }
    mockPrefersDark(false);
    run();
    expect(shown()).toBe('light');
  });
});
