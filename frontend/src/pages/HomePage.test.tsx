import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { authApi } from '../api/auth.api';
import { demoUser, renderAt } from '../test-utils/renderApp';

jest.mock('../api/auth.api');
const mockedAuth = jest.mocked(authApi);

describe('HomePage', () => {
  afterEach(() => jest.resetAllMocks());

  it('greets the user and logs out back to the auth page', async () => {
    mockedAuth.me.mockResolvedValue(demoUser);
    mockedAuth.logout.mockResolvedValue();
    const user = userEvent.setup();
    renderAt('/');

    expect(await screen.findByRole('heading', { name: 'Hello, Ada Lovelace' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Log out' }));

    expect(await screen.findByRole('heading', { name: 'Welcome back' })).toBeInTheDocument();
    expect(mockedAuth.logout).toHaveBeenCalledTimes(1);
  });
});
