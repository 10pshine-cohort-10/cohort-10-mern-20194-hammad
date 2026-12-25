import { act, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { authApi } from '../api/auth.api';
import { notesApi } from '../api/notes.api';
import { usersApi } from '../api/users.api';
import { lastSocket } from '../test-utils/fakeSocket';
import { apiError, buildStats, demoUser, pageOf, renderAt } from '../test-utils/renderApp';

jest.mock('../api/auth.api');
jest.mock('../api/notes.api');
jest.mock('../api/users.api');
const mockedAuth = jest.mocked(authApi);

const unverified = { ...demoUser, isVerified: false };
const LINK = '/verify-email?token=abc';
const banner = (): HTMLElement | null =>
  screen.queryByRole('region', { name: 'Confirm your email' });
const heading = (name: string): Promise<HTMLElement> => screen.findByRole('heading', { name });

beforeEach(() => {
  mockedAuth.me.mockResolvedValue(unverified);
  jest.mocked(notesApi).list.mockResolvedValue(pageOf([]));
  jest.mocked(notesApi).dueReminders.mockResolvedValue({ notes: [], checkedAt: 'now' });
  jest.mocked(usersApi).stats.mockResolvedValue(buildStats());
});
afterEach(() => jest.resetAllMocks());

describe('VerifyEmailPage', () => {
  it('confirms the address once, and the banner is gone in the app', async () => {
    mockedAuth.verifyEmail.mockResolvedValue();
    renderAt(LINK);
    expect(await heading('Email confirmed')).toBeInTheDocument();
    expect(mockedAuth.verifyEmail.mock.calls).toEqual([['abc']]);

    await userEvent.click(await screen.findByRole('link', { name: 'Go to my notes' }));
    expect(await heading('No notes yet')).toBeInTheDocument();
    expect(banner()).not.toBeInTheDocument();
  });

  it('works for a guest, who can go on to log in', async () => {
    mockedAuth.me.mockRejectedValue(apiError(401, 'AUTH_REQUIRED', 'Authentication required'));
    mockedAuth.verifyEmail.mockResolvedValue();
    renderAt(LINK);
    expect(await heading('Email confirmed')).toBeInTheDocument();
    expect(await screen.findByRole('link', { name: 'Log in' })).toBeInTheDocument();
  });

  it.each([
    ['TOKEN_EXPIRED', 'This link has expired'],
    ['TOKEN_INVALID', 'This link doesn’t work'],
    ['TOKEN_USED', 'This link was already used'],
  ])('%s: offers a new link', async (code, title) => {
    mockedAuth.verifyEmail.mockRejectedValue(apiError(400, code, 'No'));
    mockedAuth.resendVerification.mockResolvedValue();
    renderAt(LINK);
    expect(await heading(title)).toBeInTheDocument();
    await userEvent.click(await screen.findByRole('button', { name: 'Send me a new link' }));
    expect(await screen.findByText(/^Email sent/)).toBeInTheDocument();
  });

  it('says so when the address is confirmed already, and how a guest gets a new link', async () => {
    mockedAuth.verifyEmail.mockRejectedValue(apiError(400, 'TOKEN_USED', 'No'));
    mockedAuth.me.mockResolvedValue(demoUser);
    const { unmount } = renderAt(LINK);
    expect(await screen.findByText('Your email address is already confirmed.')).toBeInTheDocument();
    unmount();

    mockedAuth.me.mockRejectedValue(apiError(401, 'AUTH_REQUIRED', 'Authentication required'));
    renderAt('/verify-email');
    expect(await heading('This link doesn’t work')).toBeInTheDocument();
    expect(await screen.findByText(/log in and choose/)).toBeInTheDocument();
    expect(mockedAuth.verifyEmail).toHaveBeenCalledTimes(1);
  });

  it('can try again when the server could not be reached', async () => {
    mockedAuth.verifyEmail
      .mockRejectedValueOnce(apiError(0, 'NETWORK_ERROR', 'Offline'))
      .mockResolvedValueOnce();
    renderAt(LINK);
    await userEvent.click(await screen.findByRole('button', { name: 'Try again' }));
    expect(await heading('Email confirmed')).toBeInTheDocument();
  });
});

describe('Unverified banner', () => {
  async function openDashboard(): Promise<HTMLElement> {
    renderAt('/');
    return screen.findByRole('region', { name: 'Confirm your email' });
  }

  it('sends the email again, and shows why it could not', async () => {
    const shown = await openDashboard();
    expect(shown).toHaveTextContent('ada@example.com');
    const button = within(shown).getByRole('button', { name: 'Resend email' });

    mockedAuth.resendVerification.mockResolvedValueOnce();
    await userEvent.click(button);
    expect(await screen.findByText(/^Email sent/)).toBeInTheDocument();
    mockedAuth.resendVerification.mockRejectedValueOnce(
      apiError(429, 'EMAIL_SENT_RECENTLY', 'We just sent you an email.'),
    );
    await userEvent.click(button);
    expect(await screen.findByText('We just sent you an email.')).toBeInTheDocument();
  });

  it('goes away when the address turns out to be confirmed', async () => {
    const shown = await openDashboard();
    mockedAuth.resendVerification.mockRejectedValueOnce(
      apiError(409, 'EMAIL_ALREADY_VERIFIED', 'Already'),
    );
    await userEvent.click(within(shown).getByRole('button', { name: 'Resend email' }));
    expect(await screen.findByText('Your email is already confirmed.')).toBeInTheDocument();
    expect(banner()).not.toBeInTheDocument();
  });

  it('goes away when the link is opened in another tab', async () => {
    await openDashboard();
    act(() => lastSocket().receive('user:verified', {}));
    expect(banner()).not.toBeInTheDocument();
  });

  it('is not there for confirmed users; the profile shows a badge either way', async () => {
    const { unmount } = renderAt('/profile');
    expect(await screen.findByText('Not verified')).toBeInTheDocument();
    unmount();
    mockedAuth.me.mockResolvedValue(demoUser);
    renderAt('/profile');
    expect(await screen.findByText('Verified')).toBeInTheDocument();
    expect(banner()).not.toBeInTheDocument();
  });
});
