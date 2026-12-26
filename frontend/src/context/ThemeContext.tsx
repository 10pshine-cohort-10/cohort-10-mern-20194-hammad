import {
  createContext,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type ReactElement,
  type ReactNode,
} from 'react';
import { usersApi } from '../api/users.api';
import { useAuth } from '../hooks/useAuth';
import { useToast } from '../hooks/useToast';
import type { Preferences, Theme, ViewMode } from '../types/models';
import { readPreferences, writePreferences } from '../utils/storage';
import { applyTheme, nextTheme, onSystemThemeChange, resolveTheme } from '../utils/theme';
import { errorMessage } from './noteMoves';

export interface ThemeContextValue extends Preferences {
  /** The theme a button that steps through all three goes to next. */
  upcomingTheme: Theme;
  setTheme: (theme: Theme) => void;
  setViewMode: (viewMode: ViewMode) => void;
}

const systemTheme = (): 'light' | 'dark' => resolveTheme('system');

export const ThemeContext = createContext<ThemeContextValue | null>(null);

type Props = { children: ReactNode };

/**
 * The user's display preferences: theme, and notes as a grid or a list. They start from this
 * browser's copy, so the page looks right at once; after login the account's own replace them.
 * Changes show immediately, are saved to the account, and go back if saving fails.
 */
export function ThemeProvider({ children }: Props): ReactElement {
  const { user } = useAuth();
  const toast = useToast();
  const [preferences, setPreferences] = useState<Preferences>(readPreferences);
  const [syncedUserId, setSyncedUserId] = useState<string | null>(null);
  const userId = user?.id ?? null;

  // Someone logged in (or the session was restored): use their preferences from this render on.
  if (userId !== syncedUserId) {
    setSyncedUserId(userId);
    if (user) setPreferences(user.preferences);
  }

  const { theme } = preferences;
  // Re-renders when the operating system switches, for the "system" theme and its button.
  const system = useSyncExternalStore(onSystemThemeChange, systemTheme);
  const upcomingTheme = nextTheme(theme, system);
  useLayoutEffect(() => applyTheme(theme === 'system' ? system : theme), [theme, system]);

  useEffect(() => writePreferences(preferences), [preferences]);

  const owner = useRef(userId);
  /** What is showing, including changes still being saved. */
  const latest = useRef(preferences);
  /** What the account has. */
  const saved = useRef(preferences);
  useEffect(() => {
    latest.current = preferences;
  }, [preferences]);
  useEffect(() => {
    owner.current = user?.id ?? null;
    if (user) saved.current = user.preferences;
  }, [user]);

  // One request at a time, so quick changes can't reach the server in the wrong order.
  const queue = useRef(Promise.resolve());

  const change = useCallback(
    <K extends keyof Preferences>(key: K, value: Preferences[K]): void => {
      const changedBy = owner.current;
      const show = (next: Preferences[K]): void => {
        latest.current = { ...latest.current, [key]: next };
        setPreferences(latest.current);
      };
      // False once it was changed again, or by the time someone else is logged in.
      const current = (): boolean => owner.current === changedBy && latest.current[key] === value;

      show(value);
      queue.current = queue.current.then(async () => {
        if (!current() || saved.current[key] === value) return;
        try {
          await usersApi.updatePreferences({ [key]: value });
          if (owner.current === changedBy) saved.current = { ...saved.current, [key]: value };
        } catch (err) {
          if (!current()) return;
          show(saved.current[key]);
          const what = key === 'theme' ? 'theme' : 'view';
          toast.error(`Could not save the ${what}. ${errorMessage(err)}`);
        }
      });
    },
    [toast],
  );

  const value = useMemo<ThemeContextValue>(
    () => ({
      ...preferences,
      upcomingTheme,
      setTheme: (next) => change('theme', next),
      setViewMode: (next) => change('viewMode', next),
    }),
    [preferences, upcomingTheme, change],
  );

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}
