import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { authApi } from '../api/auth.api';
import { notesApi } from '../api/notes.api';
import { usersApi } from '../api/users.api';
import { apiError, buildStats, demoUser, pageOf, renderAt } from '../test-utils/renderApp';

jest.mock('../api/auth.api');
jest.mock('../api/notes.api');
jest.mock('../api/users.api');
const mockedAuth = jest.mocked(authApi);
const mockedUsers = jest.mocked(usersApi);

type UserEvent = ReturnType<typeof userEvent.setup>;

async function openProfile(path = '/profile'): Promise<UserEvent> {
  mockedAuth.me.mockResolvedValue(demoUser);
  jest.mocked(notesApi).list.mockResolvedValue(pageOf([]));
  const user = userEvent.setup();
  renderAt(path);
  await screen.findByRole('heading', { name: path === '/' ? 'Notes' : 'Profile', level: 1 });
  return user;
}

describe('ProfilePage', () => {
  beforeEach(() => {
    mockedUsers.stats.mockResolvedValue(buildStats({ total: 12, pinned: 3 }));
  });
  afterEach(() => jest.resetAllMocks());

  it('opens from the account menu and shows the details and stats', async () => {
    const user = await openProfile('/');
    await user.click(screen.getByRole('button', { name: /Account menu/ }));
    await user.click(screen.getByRole('menuitem', { name: 'Profile' }));

    expect(screen.queryByRole('menu')).not.toBeInTheDocument();
    const details = await screen.findByRole('region', { name: 'Your details' });
    expect(within(details).getByRole('heading', { name: 'Ada Lovelace' })).toBeInTheDocument();
    expect(details).toHaveTextContent('AL');
    expect(details).toHaveTextContent('ada@example.com');
    expect(details).toHaveTextContent(/Member since .*202[56]/);

    expect(await screen.findByText('12')).toBeInTheDocument();
    expect(screen.getAllByRole('term').map((term) => term.textContent)).toEqual([
      'Notes',
      'Pinned',
      'Archived',
      'In trash',
      'Labels',
      'Reminders',
      'Checklists',
    ]);
  });

  it('offers a retry when the stats fail to load', async () => {
    mockedUsers.stats.mockRejectedValueOnce(apiError(500, 'INTERNAL_ERROR', 'Boom'));
    const user = await openProfile();

    expect(await screen.findByRole('alert')).toHaveTextContent('stats couldn’t be loaded');
    await user.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByText('12')).toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('logs out', async () => {
    mockedAuth.logout.mockResolvedValue();
    const user = await openProfile();
    await user.click(screen.getByRole('button', { name: 'Log out' }));
    expect(await screen.findByRole('heading', { name: 'Welcome back' })).toBeInTheDocument();
  });

  describe('name', () => {
    it('saves a new name, updates the app and returns focus', async () => {
      mockedUsers.updateName.mockResolvedValue({ ...demoUser, name: 'Grace Hopper' });
      const user = await openProfile();

      await user.click(screen.getByRole('button', { name: 'Edit name' }));
      const input = screen.getByLabelText('Name');
      expect(input).toHaveFocus();
      await user.clear(input);
      await user.type(input, ' Grace Hopper {Enter}');

      expect(await screen.findByRole('heading', { name: 'Grace Hopper' })).toBeInTheDocument();
      expect(mockedUsers.updateName).toHaveBeenCalledWith('Grace Hopper');
      expect(
        screen.getByRole('button', { name: 'Account menu for Grace Hopper' }),
      ).toHaveTextContent('GH');
      expect(screen.getByRole('button', { name: 'Edit name' })).toHaveFocus();
    });

    it('validates, and closes on Esc or when nothing changed, without a request', async () => {
      const user = await openProfile();
      const open = async (): Promise<HTMLElement> => {
        await user.click(screen.getByRole('button', { name: 'Edit name' }));
        return screen.getByLabelText('Name');
      };

      await user.clear(await open());
      await user.click(screen.getByRole('button', { name: 'Save' }));
      expect(screen.getByText('Name is required')).toBeInTheDocument();
      await user.click(screen.getByLabelText('Name'));
      await user.keyboard('{Escape}');
      expect(screen.queryByLabelText('Name')).not.toBeInTheDocument();

      await open();
      await user.click(screen.getByRole('button', { name: 'Save' }));
      await waitFor(() => expect(screen.queryByLabelText('Name')).not.toBeInTheDocument());
      expect(mockedUsers.updateName).not.toHaveBeenCalled();
    });

    it('shows a server error and stays open', async () => {
      mockedUsers.updateName.mockRejectedValue(apiError(500, 'INTERNAL_ERROR', 'Server trouble'));
      const user = await openProfile();
      await user.click(screen.getByRole('button', { name: 'Edit name' }));
      await user.type(screen.getByLabelText('Name'), ' II{Enter}');
      expect(await screen.findByText('Server trouble')).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Save' })).toBeEnabled();
    });
  });

  describe('password', () => {
    async function fill(
      user: UserEvent,
      current: string,
      next: string,
      confirm: string,
    ): Promise<void> {
      for (const [label, value] of [
        ['Current password', current],
        ['New password', next],
        ['Confirm new password', confirm],
      ] as const) {
        const input = screen.getByLabelText(label);
        await user.clear(input);
        if (value) await user.type(input, value);
      }
      await user.click(screen.getByRole('button', { name: 'Change password' }));
    }

    it('validates before sending', async () => {
      const user = await openProfile();

      await fill(user, '', 'short', 'other');
      expect(screen.getByText('Current password is required')).toBeInTheDocument();
      expect(screen.getByText('Password must be at least 8 characters')).toBeInTheDocument();
      expect(screen.getByText('The passwords do not match')).toBeInTheDocument();

      await fill(user, 'same-pass1', 'same-pass1', 'same-pass1');
      expect(screen.getByText(/must be different from the current one/)).toBeInTheDocument();
      expect(mockedUsers.changePassword).not.toHaveBeenCalled();
    });

    it('shows a wrong current password on its field, then changes it and clears the form', async () => {
      mockedUsers.changePassword.mockRejectedValueOnce(
        apiError(400, 'INVALID_PASSWORD', 'The password is incorrect', [
          { field: 'currentPassword', location: 'body', message: 'Password is incorrect' },
        ]),
      );
      mockedUsers.changePassword.mockResolvedValueOnce(demoUser);
      const user = await openProfile();

      await fill(user, 'wrong-pass1', 'brand-new-1', 'brand-new-1');
      expect(await screen.findByText('Password is incorrect')).toBeInTheDocument();

      await fill(user, 'right-pass1', 'brand-new-1', 'brand-new-1');
      expect(await screen.findByText(/Password changed/)).toBeInTheDocument();
      expect(mockedUsers.changePassword).toHaveBeenLastCalledWith({
        currentPassword: 'right-pass1',
        newPassword: 'brand-new-1',
      });
      await waitFor(() => expect(screen.getByLabelText('Current password')).toHaveValue(''));
      expect(screen.getByRole('button', { name: 'Change password' })).toBeEnabled();
    });
  });

  describe('deleting the account', () => {
    async function openDialog(): Promise<UserEvent> {
      const user = await openProfile();
      await user.click(screen.getByRole('button', { name: 'Delete my account' }));
      return user;
    }

    it('needs the exact email and the password, and can be cancelled', async () => {
      const user = await openDialog();
      const dialog = screen.getByRole('dialog', { name: 'Delete your account?' });
      expect(within(dialog).getByLabelText('Your email')).toHaveFocus();

      await user.type(within(dialog).getByLabelText('Your email'), 'bob@example.com');
      await user.click(within(dialog).getByRole('button', { name: 'Delete account' }));
      expect(within(dialog).getByText(/exactly as shown/)).toBeInTheDocument();
      expect(within(dialog).getByText('Password is required')).toBeInTheDocument();
      expect(mockedUsers.deleteAccount).not.toHaveBeenCalled();

      await user.click(within(dialog).getByRole('button', { name: 'Cancel' }));
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });

    it('deletes the account and goes to the auth page without a logout request', async () => {
      mockedUsers.deleteAccount.mockResolvedValue();
      const user = await openDialog();

      await user.type(screen.getByLabelText('Your email'), ' ADA@example.com');
      await user.type(screen.getByLabelText('Your password'), 'notes4ever');
      await user.click(screen.getByRole('button', { name: 'Delete account' }));

      expect(await screen.findByRole('heading', { name: 'Welcome back' })).toBeInTheDocument();
      expect(screen.getByText('Your account was deleted')).toBeInTheDocument();
      expect(mockedUsers.deleteAccount).toHaveBeenCalledWith('notes4ever');
      expect(mockedAuth.logout).not.toHaveBeenCalled();
    });

    it('shows a server error in the dialog', async () => {
      mockedUsers.deleteAccount.mockRejectedValue(apiError(0, 'NETWORK_ERROR', 'Cannot reach it'));
      const user = await openDialog();
      await user.type(screen.getByLabelText('Your email'), 'ada@example.com');
      await user.type(screen.getByLabelText('Your password'), 'notes4ever');
      await user.click(screen.getByRole('button', { name: 'Delete account' }));
      expect(await screen.findByRole('alert')).toHaveTextContent('Cannot reach it');
    });
  });
});
