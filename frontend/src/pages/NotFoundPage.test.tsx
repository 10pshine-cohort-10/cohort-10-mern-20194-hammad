import { screen } from '@testing-library/react';
import { authApi } from '../api/auth.api';
import { apiError, renderAt } from '../test-utils/renderApp';

jest.mock('../api/auth.api');
const mockedAuth = jest.mocked(authApi);

describe('NotFoundPage', () => {
  beforeEach(() => {
    mockedAuth.me.mockRejectedValue(apiError(401, 'AUTH_REQUIRED', 'Log in'));
  });
  afterEach(() => jest.resetAllMocks());

  it('is shown for an unknown route, with a link back home', () => {
    renderAt('/no/such/page');

    expect(screen.getByRole('heading', { name: /doesn’t exist/ })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Back to my notes' })).toHaveAttribute('href', '/');
  });

  it('is not shown for a known route', async () => {
    renderAt('/auth');
    expect(await screen.findByRole('heading', { name: 'Welcome back' })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: /doesn’t exist/ })).not.toBeInTheDocument();
  });
});
