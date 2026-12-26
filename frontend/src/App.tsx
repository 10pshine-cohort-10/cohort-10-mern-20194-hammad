import { lazy, Suspense, type ReactElement } from 'react';
import { Route, Routes } from 'react-router';
import { GuestRoute, ProtectedRoute } from './components/auth/RouteGuards';
import { AppLayout } from './components/layout/AppLayout';
import { AssistantPage } from './pages/AssistantPage';
import { AuthPage } from './pages/AuthPage';
import { ArchivePage } from './pages/ArchivePage';
import { DashboardPage } from './pages/DashboardPage';
import { ForgotPasswordPage } from './pages/ForgotPasswordPage';
import { LabelPage } from './pages/LabelPage';
import { NotFoundPage } from './pages/NotFoundPage';
import { ProfilePage } from './pages/ProfilePage';
import { RemindersPage } from './pages/RemindersPage';
import { ResetPasswordPage } from './pages/ResetPasswordPage';
import { TrashPage } from './pages/TrashPage';
import { VerifyEmailPage } from './pages/VerifyEmailPage';

// The editor (TipTap) is the biggest part of the app; load it only when a note is opened.
const NoteEditorRoute = lazy(() =>
  import('./pages/NoteEditorRoute').then((module) => ({ default: module.NoteEditorRoute })),
);

const editor = (
  <Suspense fallback={null}>
    <NoteEditorRoute />
  </Suspense>
);

export function App(): ReactElement {
  return (
    <Routes>
      <Route element={<ProtectedRoute />}>
        <Route element={<AppLayout />}>
          {/* The editor opens over the dashboard, at a URL that survives a refresh. */}
          <Route path="/" element={<DashboardPage />}>
            <Route path="notes/new" element={editor} />
            <Route path="notes/:id" element={editor} />
          </Route>
          <Route path="/reminders" element={<RemindersPage />}>
            <Route path="notes/:id" element={editor} />
          </Route>
          <Route path="/assistant" element={<AssistantPage />}>
            <Route path="notes/:id" element={editor} />
          </Route>
          <Route path="/archive" element={<ArchivePage />}>
            <Route path="notes/:id" element={editor} />
          </Route>
          <Route path="/labels/:labelId" element={<LabelPage />}>
            <Route path="notes/new" element={editor} />
            <Route path="notes/:id" element={editor} />
          </Route>
          <Route path="/trash" element={<TrashPage />} />
          <Route path="/profile" element={<ProfilePage />} />
        </Route>
      </Route>
      <Route element={<GuestRoute />}>
        <Route path="/auth" element={<AuthPage />} />
      </Route>
      <Route path="/forgot-password" element={<ForgotPasswordPage />} />
      <Route path="/reset-password" element={<ResetPasswordPage />} />
      <Route path="/verify-email" element={<VerifyEmailPage />} />
      <Route path="*" element={<NotFoundPage />} />
    </Routes>
  );
}
