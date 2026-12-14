import { render, type RenderResult } from '@testing-library/react';
import type { ReactElement } from 'react';
import { MemoryRouter } from 'react-router';
import { App } from '../App';
import { ApiRequestError } from '../api/client';
import { AuthProvider } from '../context/AuthContext';
import { ToastProvider } from '../context/ToastContext';
import type { ApiErrorDetail, User } from '../types/models';

export const demoUser: User = {
  id: 'u1',
  name: 'Ada Lovelace',
  email: 'ada@example.com',
  avatarUrl: null,
  preferences: { theme: 'system', viewMode: 'grid' },
  isVerified: false,
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-01T00:00:00.000Z',
};

export function apiError(
  status: number,
  code: string,
  message: string,
  details: ApiErrorDetail[] = [],
): ApiRequestError {
  return new ApiRequestError({ status, code, message, details });
}

/** Renders `ui` (the whole App by default) inside the app's providers at `path`. */
export function renderAt(path: string, ui: ReactElement = <App />): RenderResult {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <ToastProvider>
        <AuthProvider>{ui}</AuthProvider>
      </ToastProvider>
    </MemoryRouter>,
  );
}
