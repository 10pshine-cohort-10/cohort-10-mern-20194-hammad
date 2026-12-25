import type { NoteStats, Preferences, User } from '../types/models';
import { api } from './client';

export interface ChangePasswordInput {
  currentPassword: string;
  newPassword: string;
}

interface UserPayload {
  user: User;
}

/** The logged-in user's own account. */
export const usersApi = {
  updateName: async (name: string): Promise<User> =>
    (await api.patch<UserPayload>('/users/me', { name })).user,

  /** Changes only the given preferences. */
  updatePreferences: async (change: Partial<Preferences>): Promise<User> =>
    (await api.patch<UserPayload>('/users/me/preferences', change)).user,

  stats: async (): Promise<NoteStats> =>
    (await api.get<{ stats: NoteStats }>('/users/me/stats')).stats,

  /** Also logs the user out on every other device. */
  changePassword: async (input: ChangePasswordInput): Promise<User> =>
    (await api.patch<UserPayload>('/users/me/password', input)).user,

  deleteAccount: async (password: string): Promise<void> => {
    await api.delete<null>('/users/me', { data: { password } });
  },
};
