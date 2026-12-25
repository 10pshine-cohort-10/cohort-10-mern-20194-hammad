import { render, type RenderResult } from '@testing-library/react';
import type { ReactElement } from 'react';
import { MemoryRouter } from 'react-router';
import { App } from '../App';
import { ApiRequestError } from '../api/client';
import { AuthProvider } from '../context/AuthContext';
import { ThemeProvider } from '../context/ThemeContext';
import { ToastProvider } from '../context/ToastContext';
import type { ApiErrorDetail, Note, NoteStats, Page, User } from '../types/models';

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

let noteCounter = 0;

/** A note as the API sends it; override any field. */
export function buildNote(overrides: Partial<Note> = {}): Note {
  noteCounter += 1;
  return {
    id: `note-${noteCounter}`,
    title: `Note ${noteCounter}`,
    content: `<p>Body ${noteCounter}</p>`,
    contentText: `Body ${noteCounter}`,
    type: 'text',
    checklist: [],
    color: 'default',
    labels: [],
    isPinned: false,
    isArchived: false,
    trashedAt: null,
    position: 0,
    reminderAt: null,
    reminderSentAt: null,
    attachments: [],
    createdAt: '2026-12-01T10:00:00.000Z',
    updatedAt: '2026-12-01T10:00:00.000Z',
    ...overrides,
  };
}

export function buildStats(overrides: Partial<NoteStats> = {}): NoteStats {
  return {
    total: 0,
    pinned: 0,
    archived: 0,
    trashed: 0,
    labels: 0,
    reminders: 0,
    checklists: 0,
    ...overrides,
  };
}

export function pageOf(items: Note[], total = items.length, page = 1): Page<Note> {
  return { items, page, limit: 100, total };
}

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
        <AuthProvider>
          <ThemeProvider>{ui}</ThemeProvider>
        </AuthProvider>
      </ToastProvider>
    </MemoryRouter>,
  );
}
