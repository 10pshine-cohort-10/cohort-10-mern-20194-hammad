import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { authApi } from '../api/auth.api';
import { apiError, demoUser, renderAt } from '../test-utils/renderApp';

jest.mock('../api/auth.api');
const mockedAuth = jest.mocked(authApi);

const LINK = '/reset-password?token=abc';
const heading = (name: string): Promise<HTMLElement> => screen.findByRole('heading', { name });

beforeEach(() => {
  mockedAuth.me.mockRejectedValue(apiError(401, 'AUTH_REQUIRED', 'Log in'));
});
afterEach(() => jest.resetAllMocks());

describe('ForgotPasswordPage', () => {
  it('starts from the log in form with the typed address, and sends the link', async () => {
    mockedAuth.forgotPassword.mockResolvedValue();
    renderAt('/auth');
    await userEvent.type(await screen.findByLabelText('Email'), 'ada@example.com');
    await userEvent.click(screen.getByRole('link', { name: 'Forgot password?' }));

    expect(await heading('Forgot your password?')).toBeInTheDocument();
    expect(screen.getByLabelText('Email')).toHaveValue('ada@example.com');
    await userEvent.click(screen.getByRole('button', { name: 'Email me a link' }));

    expect(await heading('Check your email')).toBeInTheDocument();
    expect(screen.getByText(/^If ada@example.com has an Inkwell account/)).toBeInTheDocument();
    expect(mockedAuth.forgotPassword.mock.calls).toEqual([['ada@example.com']]);

    // A typo can be corrected without starting over.
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(screen.getByLabelText('Email')).toHaveValue('ada@example.com');
    await userEvent.click(screen.getByRole('link', { name: 'Back to log in' }));
    expect(await heading('Welcome back')).toBeInTheDocument();
  });

  it('checks the address first, and shows a server error', async () => {
    mockedAuth.forgotPassword.mockRejectedValue(
      apiError(503, 'EMAIL_UNAVAILABLE', 'This server is not set up to send email'),
    );
    renderAt('/forgot-password');
    const send = await screen.findByRole('button', { name: 'Email me a link' });
    await userEvent.click(send);
    expect(screen.getByText('Email is required')).toBeInTheDocument();
    expect(mockedAuth.forgotPassword).not.toHaveBeenCalled();

    await userEvent.type(screen.getByLabelText('Email'), 'ada@example.com');
    await userEvent.click(send);
    expect(await screen.findByRole('alert')).toHaveTextContent('not set up to send email');
  });
});

describe('ResetPasswordPage', () => {
  async function submit(password = 'new-pass1', confirm = password): Promise<void> {
    await userEvent.type(await screen.findByLabelText('New password'), password);
    await userEvent.type(screen.getByLabelText('Confirm new password'), confirm);
    await userEvent.click(screen.getByRole('button', { name: 'Set new password' }));
  }

  it('sets the password and leads to log in', async () => {
    mockedAuth.resetPassword.mockResolvedValue();
    renderAt(LINK);
    await submit();
    expect(await heading('Password changed')).toBeInTheDocument();
    expect(mockedAuth.resetPassword.mock.calls).toEqual([
      [{ token: 'abc', password: 'new-pass1' }],
    ]);
    await userEvent.click(screen.getByRole('link', { name: 'Log in' }));
    expect(await heading('Welcome back')).toBeInTheDocument();
  });

  it('forgets the session of this browser, which the reset ended', async () => {
    mockedAuth.me.mockResolvedValueOnce(demoUser);
    mockedAuth.resetPassword.mockResolvedValue();
    renderAt(LINK);
    await waitFor(() => expect(mockedAuth.me).toHaveBeenCalledTimes(1));
    await submit();
    expect(await heading('Password changed')).toBeInTheDocument();
    await waitFor(() => expect(mockedAuth.me).toHaveBeenCalledTimes(2));
    await userEvent.click(screen.getByRole('link', { name: 'Log in' }));
    expect(await heading('Welcome back')).toBeInTheDocument();
  });

  it('checks the passwords first, and shows what the server refuses', async () => {
    mockedAuth.resetPassword.mockRejectedValueOnce(
      apiError(400, 'VALIDATION_ERROR', 'No', [{ field: 'password', message: 'Too common' }]),
    );
    mockedAuth.resetPassword.mockRejectedValueOnce(apiError(500, 'INTERNAL_ERROR', 'Server error'));
    renderAt(LINK);
    await submit('new-pass1', 'other');
    expect(screen.getByText('The passwords do not match')).toBeInTheDocument();
    expect(mockedAuth.resetPassword).not.toHaveBeenCalled();

    await userEvent.clear(screen.getByLabelText('Confirm new password'));
    await userEvent.type(screen.getByLabelText('Confirm new password'), 'new-pass1');
    const save = screen.getByRole('button', { name: 'Set new password' });
    await userEvent.click(save);
    expect(await screen.findByText('Too common')).toBeInTheDocument();
    await userEvent.click(save);
    expect(await screen.findByRole('alert')).toHaveTextContent('Server error');
  });

  it.each([
    ['TOKEN_EXPIRED', 'This link has expired'],
    ['TOKEN_INVALID', 'This link doesn’t work'],
    ['TOKEN_USED', 'This link was already used'],
  ])('%s: offers a new link', async (code, title) => {
    mockedAuth.resetPassword.mockRejectedValue(apiError(400, code, 'No'));
    renderAt(LINK);
    await submit();
    expect(await heading(title)).toBeInTheDocument();
    await userEvent.click(screen.getByRole('link', { name: 'Get a new link' }));
    expect(await heading('Forgot your password?')).toBeInTheDocument();
  });

  it('a link without a token does not work', async () => {
    renderAt('/reset-password');
    expect(await heading('This link doesn’t work')).toBeInTheDocument();
  });
});
