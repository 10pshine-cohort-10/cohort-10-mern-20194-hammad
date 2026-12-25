import type { ReactElement } from 'react';
import { Navigate, Outlet, useLocation, type Location } from 'react-router';
import { useAuth } from '../../hooks/useAuth';
import { Spinner } from '../common/Spinner';
import styles from './RouteGuards.module.css';

/** Where a guest was going before being sent to /auth. */
export interface RedirectState {
  from?: Pick<Location, 'pathname' | 'search' | 'hash'>;
}

function FullPageSpinner(): ReactElement {
  return (
    <div className={styles.loading}>
      <Spinner size="lg" label="Loading your session" />
    </div>
  );
}

/** Only for logged-in users. Guests go to /auth, remembering where they were headed. */
export function ProtectedRoute(): ReactElement {
  const { status } = useAuth();
  const location = useLocation();

  if (status === 'loading') return <FullPageSpinner />;
  if (status === 'guest') {
    const state: RedirectState = {
      from: { pathname: location.pathname, search: location.search, hash: location.hash },
    };
    return <Navigate to="/auth" replace state={state} />;
  }
  return <Outlet />;
}

/** Only for guests (the auth page). Logged-in users go to where they were headed, or home. */
export function GuestRoute(): ReactElement {
  const { status } = useAuth();
  const location = useLocation();

  if (status === 'loading') return <FullPageSpinner />;
  if (status === 'authenticated') {
    const from = (location.state as RedirectState | null)?.from;
    const target = from && from.pathname !== '/auth' ? from : '/';
    return <Navigate to={target} replace />;
  }
  return <Outlet />;
}
