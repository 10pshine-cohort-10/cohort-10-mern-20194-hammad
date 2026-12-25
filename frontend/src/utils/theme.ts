import type { Theme } from '../types/models';

const DARK_QUERY = '(prefers-color-scheme: dark)';

/** The theme actually shown: "system" follows the operating system setting. */
export function resolveTheme(theme: Theme): 'light' | 'dark' {
  if (theme !== 'system') return theme;
  const prefersDark =
    typeof window.matchMedia === 'function' && window.matchMedia(DARK_QUERY).matches;
  return prefersDark ? 'dark' : 'light';
}

/** Applies a theme by setting data-theme on <html> (variables.css switches on it). */
export function applyTheme(theme: Theme): void {
  document.documentElement.dataset.theme = resolveTheme(theme);
}

/** Calls back when the operating system switches between light and dark. Returns the cleanup. */
export function onSystemThemeChange(callback: () => void): () => void {
  if (typeof window.matchMedia !== 'function') return () => undefined;
  const query = window.matchMedia(DARK_QUERY);
  query.addEventListener('change', callback);
  return () => query.removeEventListener('change', callback);
}

/**
 * The next theme for a button that steps through all three. From "system" it goes to the
 * opposite of what is showing, so the first press always changes something.
 */
export function nextTheme(theme: Theme, system: 'light' | 'dark'): Theme {
  const opposite = system === 'dark' ? 'light' : 'dark';
  if (theme === 'system') return opposite;
  return theme === opposite ? system : 'system';
}
