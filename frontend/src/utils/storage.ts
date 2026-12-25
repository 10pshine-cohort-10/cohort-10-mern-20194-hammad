import type { Preferences } from '../types/models';

/** Also read by public/theme-init.js, before the app loads: keep the two in step. */
export const PREFERENCES_KEY = 'inkwell.preferences';

export const DEFAULT_PREFERENCES: Preferences = { theme: 'system', viewMode: 'grid' };

/**
 * The preferences last used in this browser. Anything missing or invalid falls back to the
 * default, as does storage the browser blocks (some private modes throw on access).
 */
export function readPreferences(): Preferences {
  try {
    const stored: unknown = JSON.parse(localStorage.getItem(PREFERENCES_KEY) ?? 'null');
    if (typeof stored !== 'object' || stored === null) return DEFAULT_PREFERENCES;
    const { theme, viewMode } = stored as Record<string, unknown>;
    return {
      theme:
        theme === 'light' || theme === 'dark' || theme === 'system'
          ? theme
          : DEFAULT_PREFERENCES.theme,
      viewMode:
        viewMode === 'grid' || viewMode === 'list' ? viewMode : DEFAULT_PREFERENCES.viewMode,
    };
  } catch {
    return DEFAULT_PREFERENCES;
  }
}

export function writePreferences(preferences: Preferences): void {
  try {
    localStorage.setItem(PREFERENCES_KEY, JSON.stringify(preferences));
  } catch {
    // Blocked or full: the account still has them, only the first paint may differ.
  }
}
