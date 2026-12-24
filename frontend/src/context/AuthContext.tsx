import {
  createContext,
  useCallback,
  useEffect,
  useMemo,
  useState,
  type ReactElement,
  type ReactNode,
} from 'react';
import { authApi, type LoginInput, type RegisterInput } from '../api/auth.api';
import { setUnauthorizedHandler } from '../api/client';
import type { User } from '../types/models';

export type AuthStatus = 'loading' | 'authenticated' | 'guest';

export interface AuthContextValue {
  user: User | null;
  status: AuthStatus;
  login: (input: LoginInput) => Promise<User>;
  register: (input: RegisterInput) => Promise<User>;
  logout: () => Promise<void>;
  /** Replaces the user after the server changed it (e.g. a new name). */
  updateUser: (user: User) => void;
  /** Forgets the user without a request, when the session is already gone on the server. */
  endSession: () => void;
}

export const AuthContext = createContext<AuthContextValue | null>(null);

type Props = { children: ReactNode };

/**
 * Holds the logged-in user. On load it restores the session from the httpOnly cookie
 * (GET /auth/me); afterwards any 401 from the API (an expired or revoked session) turns the
 * app back into a guest, and the route guards send the user to /auth.
 */
export function AuthProvider({ children }: Props): ReactElement {
  const [user, setUser] = useState<User | null>(null);
  const [status, setStatus] = useState<AuthStatus>('loading');

  const becomeGuest = useCallback(() => {
    setUser(null);
    setStatus('guest');
  }, []);

  const becomeUser = useCallback((next: User) => {
    setUser(next);
    setStatus('authenticated');
  }, []);

  useEffect(() => {
    let active = true;
    authApi
      .me()
      .then((restored) => {
        if (active) becomeUser(restored);
      })
      .catch(() => {
        // No session, an expired one, or the server is unreachable: start as a guest.
        if (active) becomeGuest();
      });
    return () => {
      active = false;
    };
  }, [becomeGuest, becomeUser]);

  useEffect(() => {
    setUnauthorizedHandler(becomeGuest);
    return () => setUnauthorizedHandler(null);
  }, [becomeGuest]);

  const login = useCallback(
    async (input: LoginInput) => {
      const loggedIn = await authApi.login(input);
      becomeUser(loggedIn);
      return loggedIn;
    },
    [becomeUser],
  );

  const register = useCallback(
    async (input: RegisterInput) => {
      const created = await authApi.register(input);
      becomeUser(created);
      return created;
    },
    [becomeUser],
  );

  const logout = useCallback(async () => {
    try {
      await authApi.logout();
    } finally {
      // Even if the request fails, forget the user locally.
      becomeGuest();
    }
  }, [becomeGuest]);

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      status,
      login,
      register,
      logout,
      updateUser: setUser,
      endSession: becomeGuest,
    }),
    [user, status, login, register, logout, becomeGuest],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
