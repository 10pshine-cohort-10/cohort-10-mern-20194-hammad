import type { User } from '../types/models';
import { api } from './client';

export interface LoginInput {
  email: string;
  password: string;
}

export interface RegisterInput extends LoginInput {
  name: string;
}

interface UserPayload {
  user: User;
}

export const authApi = {
  register: async (input: RegisterInput): Promise<User> =>
    (await api.post<UserPayload>('/auth/register', input)).user,

  login: async (input: LoginInput): Promise<User> =>
    (await api.post<UserPayload>('/auth/login', input)).user,

  logout: async (): Promise<void> => {
    await api.post<null>('/auth/logout');
  },

  /** The logged-in user, from the session cookie. Rejects with a 401 for guests. */
  me: async (): Promise<User> => (await api.get<UserPayload>('/auth/me')).user,

  /** Confirms the address with the token of an emailed link. Works without a session. */
  verifyEmail: async (token: string): Promise<void> => {
    await api.get<null>('/auth/verify-email', { params: { token } });
  },

  /** Emails the logged-in user a new link (at most one a minute). */
  resendVerification: async (): Promise<void> => {
    await api.post<null>('/auth/resend-verification');
  },
};
