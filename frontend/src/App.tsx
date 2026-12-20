import { lazy, Suspense, type ReactElement } from 'react';
import { Route, Routes } from 'react-router';
import { GuestRoute, ProtectedRoute } from './components/auth/RouteGuards';
import { AppLayout } from './components/layout/AppLayout';
import { AuthPage } from './pages/AuthPage';
import { DashboardPage } from './pages/DashboardPage';
import { NotFoundPage } from './pages/NotFoundPage';
import { ProfilePage } from './pages/ProfilePage';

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
          <Route path="/profile" element={<ProfilePage />} />
        </Route>
      </Route>
      <Route element={<GuestRoute />}>
        <Route path="/auth" element={<AuthPage />} />
      </Route>
      <Route path="*" element={<NotFoundPage />} />
    </Routes>
  );
}
