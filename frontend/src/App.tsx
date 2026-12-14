import type { ReactElement } from 'react';
import { Route, Routes } from 'react-router';
import { NotFoundPage } from './pages/NotFoundPage';
import { PlaceholderPage } from './pages/PlaceholderPage';

export function App(): ReactElement {
  return (
    <Routes>
      <Route
        path="/"
        element={
          <PlaceholderPage
            title="Your notes"
            description="The dashboard arrives in step 9. The app shell, theme and API client are ready."
          />
        }
      />
      <Route
        path="/auth"
        element={
          <PlaceholderPage
            title="Sign in to Inkwell"
            description="Sign up and log in arrive in step 7."
          />
        }
      />
      <Route path="*" element={<NotFoundPage />} />
    </Routes>
  );
}
