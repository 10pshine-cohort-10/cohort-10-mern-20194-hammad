import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { authApi } from '../api/auth.api';
import { notesApi } from '../api/notes.api';
import { apiError, demoUser, renderAt } from '../test-utils/renderApp';

jest.mock('../api/auth.api');
jest.mock('../api/notes.api');
const mockedAuth = jest.mocked(authApi);

beforeEach(() => {
  // After logging in, the dashboard loads the (empty) notes list.
  jest.mocked(notesApi).list.mockResolvedValue({ items: [], page: 1, limit: 100, total: 0 });
});

async function openAuthPage(path = '/auth'): Promise<ReturnType<typeof userEvent.setup>> {
  mockedAuth.me.mockRejectedValue(apiError(401, 'AUTH_REQUIRED', 'Log in'));
  const user = userEvent.setup();
  renderAt(path);
  await screen.findByRole('heading', { name: 'Welcome back' });
  return user;
}

describe('AuthPage', () => {
  afterEach(() => jest.resetAllMocks());

  it('switches between the log in and sign up tabs, also with the arrow keys', async () => {
    const user = await openAuthPage();
    const loginTab = screen.getByRole('tab', { name: 'Log in' });
    expect(loginTab).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByRole('form', { name: 'Log in' })).toBeInTheDocument();
    // aria-controls only points at a panel that exists.
    expect(screen.getByRole('tabpanel')).toHaveAttribute(
      'id',
      loginTab.getAttribute('aria-controls'),
    );
    expect(screen.getByRole('tab', { name: 'Sign up' })).not.toHaveAttribute('aria-controls');

    await user.click(screen.getByRole('tab', { name: 'Sign up' }));
    expect(screen.getByRole('heading', { name: 'Create your account' })).toBeInTheDocument();
    expect(screen.getByRole('form', { name: 'Sign up' })).toBeInTheDocument();

    await user.keyboard('{ArrowLeft}');
    expect(loginTab).toHaveFocus();
    expect(loginTab).toHaveAttribute('aria-selected', 'true');

    await user.keyboard('{Enter}');
    expect(screen.getByRole('form', { name: 'Log in' })).toBeInTheDocument();
  });

  it('shows client errors without calling the API', async () => {
    const user = await openAuthPage();
    await user.type(screen.getByLabelText('Email'), 'nope');
    await user.click(screen.getByRole('button', { name: 'Log in' }));

    expect(screen.getByText('Enter a valid email address')).toBeInTheDocument();
    expect(screen.getByText('Password is required')).toBeInTheDocument();
    expect(screen.getByLabelText('Email')).toHaveAttribute('aria-invalid', 'true');
    expect(mockedAuth.login).not.toHaveBeenCalled();

    // Editing a field clears its error.
    await user.type(screen.getByLabelText('Email'), 'x');
    expect(screen.queryByText('Enter a valid email address')).not.toBeInTheDocument();
  });

  it('logs in and goes back to where the user was headed', async () => {
    const user = await openAuthPage('/');
    mockedAuth.login.mockResolvedValue(demoUser);

    await user.type(screen.getByLabelText('Email'), '  ada@example.com ');
    await user.type(screen.getByLabelText('Password'), 'Demo1234');
    await user.click(screen.getByRole('button', { name: 'Log in' }));

    expect(await screen.findByRole('heading', { name: 'Notes', level: 1 })).toBeInTheDocument();
    expect(mockedAuth.login).toHaveBeenCalledWith({
      email: 'ada@example.com',
      password: 'Demo1234',
    });
  });

  it('shows a wrong-password error as a form message', async () => {
    const user = await openAuthPage();
    mockedAuth.login.mockRejectedValue(
      apiError(401, 'INVALID_CREDENTIALS', 'Invalid email or password'),
    );

    await user.type(screen.getByLabelText('Email'), 'ada@example.com');
    await user.type(screen.getByLabelText('Password'), 'wrong-pass1');
    await user.click(screen.getByRole('button', { name: 'Log in' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Invalid email or password');
    expect(screen.getByRole('button', { name: 'Log in' })).toBeEnabled();
  });

  it('shows and hides the password', async () => {
    const user = await openAuthPage();
    const password = screen.getByLabelText('Password');
    expect(password).toHaveAttribute('type', 'password');

    await user.click(screen.getByRole('button', { name: 'Show password' }));
    expect(password).toHaveAttribute('type', 'text');

    await user.click(screen.getByRole('button', { name: 'Hide password' }));
    expect(password).toHaveAttribute('type', 'password');
  });

  it('signs up, putting server field errors on their fields', async () => {
    const user = await openAuthPage();
    await user.click(screen.getByRole('tab', { name: 'Sign up' }));
    const form = screen.getByRole('form', { name: 'Sign up' });

    mockedAuth.register.mockRejectedValueOnce(
      apiError(409, 'EMAIL_TAKEN', 'Email in use', [
        { field: 'email', message: 'An account with this email already exists' },
      ]),
    );
    await user.type(within(form).getByLabelText('Name'), ' Ada ');
    await user.type(within(form).getByLabelText('Email'), 'ada@example.com');
    await user.type(within(form).getByLabelText('Password'), 'Demo1234');
    await user.click(within(form).getByRole('button', { name: 'Create account' }));

    expect(
      await within(form).findByText('An account with this email already exists'),
    ).toBeInTheDocument();
    expect(mockedAuth.register).toHaveBeenCalledWith({
      name: 'Ada',
      email: 'ada@example.com',
      password: 'Demo1234',
    });

    mockedAuth.register.mockResolvedValueOnce(demoUser);
    await user.click(within(form).getByRole('button', { name: 'Create account' }));
    await waitFor(() =>
      expect(screen.getByRole('heading', { name: 'Notes', level: 1 })).toBeInTheDocument(),
    );
  });

  it('falls back to a generic message for non-API errors', async () => {
    const user = await openAuthPage();
    mockedAuth.login.mockRejectedValue('boom');

    await user.type(screen.getByLabelText('Email'), 'ada@example.com');
    await user.type(screen.getByLabelText('Password'), 'Demo1234');
    await user.click(screen.getByRole('button', { name: 'Log in' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Something went wrong');
  });
});
