import { screen } from '@testing-library/react';
import type { ReactElement } from 'react';
import { Link, Route, Routes, useLocation } from 'react-router';
import { authApi } from '../../api/auth.api';
import { apiError, demoUser, renderAt } from '../../test-utils/renderApp';
import { GuestRoute, ProtectedRoute } from './RouteGuards';

jest.mock('../../api/auth.api');
const mockedAuth = jest.mocked(authApi);

function Where(): ReactElement {
  const location = useLocation();
  return <p>at {location.pathname + location.search + location.hash}</p>;
}

const routes = (
  <Routes>
    <Route element={<ProtectedRoute />}>
      <Route path="/notes/:id" element={<Where />} />
      <Route path="/" element={<Where />} />
    </Route>
    <Route element={<GuestRoute />}>
      <Route path="/auth" element={<Link to="/">guest page</Link>} />
    </Route>
  </Routes>
);

describe('route guards', () => {
  afterEach(() => jest.resetAllMocks());

  it('shows a spinner while the session is being restored', () => {
    mockedAuth.me.mockReturnValue(new Promise(() => undefined));
    renderAt('/notes/1', routes);
    expect(screen.getByRole('status', { name: 'Loading your session' })).toBeInTheDocument();
  });

  it('sends guests from a protected page to /auth', async () => {
    mockedAuth.me.mockRejectedValue(apiError(401, 'AUTH_REQUIRED', 'Log in'));
    renderAt('/notes/1', routes);
    expect(await screen.findByText('guest page')).toBeInTheDocument();
  });

  it('lets logged-in users through', async () => {
    mockedAuth.me.mockResolvedValue(demoUser);
    renderAt('/notes/1?q=x#top', routes);
    expect(await screen.findByText('at /notes/1?q=x#top')).toBeInTheDocument();
  });

  it('sends logged-in users from /auth home', async () => {
    mockedAuth.me.mockResolvedValue(demoUser);
    renderAt('/auth', routes);
    expect(await screen.findByText('at /')).toBeInTheDocument();
  });
});
